"""
PPO training for MIN-RTS.
Replaces REINFORCE with clipped PPO objective + GAE advantage estimation.
Adds a value head to the policy network.

Reward structure (implemented here for the Python engine only —
`train_ppo_js.py` keeps the older per-unit scheme until we've confirmed these changes
produce better behaviour):

- Per round, per player: `delta_units − 0.01`, where `delta_units` is the change in
  the player's controlled-unit count over the round. Applied once to each unit-step
  entry of that player in that round without dividing by the number of acting units.
  Rationale: all units of a player share the team signal (cooperative credit
  assignment), and a delta-based formula keeps cumulative shaping bounded by net
  captures so the ±100 terminal bonus stays dominant.
- Terminal: +100 on the winner's last trajectory entry, −100 on each loser's last
  trajectory entry, 0 on draw. Unchanged from the previous version.

Shared weights are retained by design choice — one `ActorCritic` is shared across all
players and all units in self-play. Separate per-player networks are a future
experiment (see "Training experiments" in ROADMAP.md).

Defaults tuned for the agreed training setup: map length 9, 3 players, max_rounds 200,
pattern "Kaleido" (Snowflake placement + one randomly-chosen symmetric hole orbit;
this matches the default the game uses everywhere else and adds a modest amount of
positional variation per seed without changing the observation encoding).
"""

import os
import time
import json
import torch
import torch.nn as nn
import torch.nn.functional as F
import torch.optim as optim
from typing import Optional

from .engine import Game, Player, Unit
from .observation import build_unit_observation, apply_action
from .recording import GameRecorder


# ============================================================
# ACTOR-CRITIC NETWORK
# ============================================================

class ActorCritic(nn.Module):
    """Shared backbone with policy head and value head.
    Input(140) → 64 → 64 → [policy(7), value(1)]
    """
    def __init__(self, input_size=140, hidden_size=64, num_actions=7):
        super().__init__()
        self.fc1 = nn.Linear(input_size, hidden_size)
        self.fc2 = nn.Linear(hidden_size, hidden_size)
        self.policy_head = nn.Linear(hidden_size, num_actions)
        self.value_head = nn.Linear(hidden_size, 1)

    def forward(self, x):
        x = F.relu(self.fc1(x))
        x = F.relu(self.fc2(x))
        log_probs = F.log_softmax(self.policy_head(x), dim=-1)
        value = self.value_head(x).squeeze(-1)
        return log_probs, value

    def get_action_and_value(self, obs, deterministic=False):
        """Single observation → (action, log_prob, value)."""
        log_probs, value = self.forward(obs.unsqueeze(0))
        log_probs = log_probs.squeeze(0)
        value = value.squeeze(0)
        if deterministic:
            action = log_probs.argmax().item()
        else:
            action = torch.distributions.Categorical(logits=log_probs).sample().item()
        return action, log_probs[action], value


# ============================================================
# TRAJECTORY STORAGE
# ============================================================

class TrajectoryBuffer:
    """Stores (obs, action, log_prob, value, reward, done) tuples."""
    def __init__(self):
        self.obs = []
        self.actions = []
        self.log_probs = []
        self.values = []
        self.rewards = []
        self.dones = []

    def add(self, obs, action, log_prob, value, reward=0.0, done=False):
        self.obs.append(obs)
        self.actions.append(action)
        self.log_probs.append(log_prob)
        self.values.append(value)
        self.rewards.append(reward)
        self.dones.append(done)

    def __len__(self):
        return len(self.obs)

    def compute_gae(self, gamma=0.99, lam=0.95):
        """Compute GAE advantages and returns."""
        n = len(self.rewards)
        if n == 0:
            return [], []
        advantages = [0.0] * n
        returns = [0.0] * n
        gae = 0.0
        # Bootstrap: assume V(terminal) = 0
        next_value = 0.0
        for t in range(n - 1, -1, -1):
            if self.dones[t]:
                next_value = 0.0
                gae = 0.0
            delta = self.rewards[t] + gamma * next_value - self.values[t].item()
            gae = delta + gamma * lam * gae
            advantages[t] = gae
            returns[t] = gae + self.values[t].item()
            next_value = self.values[t].item()
        return advantages, returns

    def get_tensors(self, advantages, returns):
        return {
            "obs": torch.stack(self.obs),
            "actions": torch.tensor(self.actions, dtype=torch.long),
            "old_log_probs": torch.stack(self.log_probs).detach(),
            "advantages": torch.tensor(advantages, dtype=torch.float32),
            "returns": torch.tensor(returns, dtype=torch.float32),
        }


# ============================================================
# GAME PLAYING
# ============================================================

def play_game_ppo(model: ActorCritic, seed: int, max_rounds: int = 200,
                  map_length: int = 9, num_players: int = 3,
                  deterministic: bool = False, record: bool = False,
                  time_penalty: float = 0.01, pattern: str = "Kaleido"):
    """Play one self-play game, collecting trajectory data for PPO.

    Reward assignment is per-player (not per-unit): once per round, each player gets
    a single shaping value equal to `delta_units − time_penalty`, and that value is
    written into every unit-step of that player's buffer for that round without
    dividing by the number of acting units. The terminal ±100 bonus is likewise
    attached to the last entry of each player's buffer.

    Returns:
        winner_idx: player index (0..num_players-1) or -1 for draw
        buffers: dict of {player_index: TrajectoryBuffer}
        round_count: int
        recorder: GameRecorder or None
    """
    Unit._counter = 0
    Player._counter = 0
    game = Game(num_players=num_players, map_length=map_length, pattern=pattern,
                max_rounds=max_rounds, seed=seed)
    # Fix player-index mapping to the game's original active-player order,
    # since conversions change status mid-game.
    initial_active = game.get_active_players()
    n = len(initial_active)

    recorder = None
    if record:
        recorder = GameRecorder()
        recorder.record_header(game)

    buffers = {pi: TrajectoryBuffer() for pi in range(n)}

    for round_num in range(max_rounds):
        # Snapshot unit counts BEFORE the round so we can compute per-player deltas.
        # `initial_active[pi]` is the same Player object throughout; its `units` dict
        # shrinks (captures, deaths) and grows (conversions) as the game progresses.
        units_before = {pi: initial_active[pi].get_total_units() for pi in range(n)}

        steps_this_round = {pi: 0 for pi in range(n)}
        for pi, player in enumerate(initial_active):
            if player.status != "Playing":
                continue
            for unit in list(player.units.values()):
                obs = build_unit_observation(unit, game)
                obs_tensor = torch.tensor(obs, dtype=torch.float32)
                action, log_prob, value = model.get_action_and_value(
                    obs_tensor, deterministic=deterministic)
                buffers[pi].add(obs_tensor, action, log_prob, value)
                apply_action(unit, action, game)
                steps_this_round[pi] += 1

        game.play_next_round()

        if record:
            recorder.record_round(game, game._previous_round)

        # Per-player, per-round shaping: all acting units of a player get the same
        # team-level reward for this round. Delta-based so cumulative shaping is
        # bounded by net captures; a small constant time penalty discourages
        # arbitrarily long stalemates.
        for pi, player in enumerate(initial_active):
            n_steps = steps_this_round[pi]
            if n_steps == 0:
                continue
            delta_units = player.get_total_units() - units_before[pi]
            shaping = float(delta_units) - time_penalty
            for i in range(n_steps):
                buffers[pi].rewards[-(i + 1)] += shaping

        if game.status == "Over":
            break

    # Assign terminal bonus: winner +100, losers -100, draw 0. Per-player already —
    # each player's last trajectory entry carries their own terminal signal.
    winner = game.get_winner()
    winner_idx = -1
    if winner is not None and winner in initial_active:
        winner_idx = initial_active.index(winner)

    for pi in range(n):
        buf = buffers[pi]
        if len(buf) > 0:
            if winner_idx == pi:
                buf.rewards[-1] += 100.0
            elif winner_idx == -1:
                pass  # draw: no terminal bonus
            else:
                buf.rewards[-1] -= 100.0
            buf.dones[-1] = True

    return winner_idx, buffers, game.round_counter, recorder


# ============================================================
# PPO UPDATE
# ============================================================

def ppo_update(model: ActorCritic, optimizer: optim.Optimizer,
               batch: dict, clip_eps: float = 0.2, vf_coeff: float = 0.5,
               ent_coeff: float = 0.01, max_grad_norm: float = 0.5,
               num_mini_epochs: int = 4):
    """Run PPO update on a batch of data.

    Returns dict of metrics.
    """
    obs = batch["obs"]
    actions = batch["actions"]
    old_log_probs = batch["old_log_probs"]
    advantages = batch["advantages"]
    returns = batch["returns"]

    # Normalize advantages
    if advantages.std() > 1e-8:
        advantages = (advantages - advantages.mean()) / (advantages.std() + 1e-8)

    total_policy_loss = 0.0
    total_value_loss = 0.0
    total_entropy = 0.0
    total_clip_fraction = 0.0
    n_updates = 0

    for _ in range(num_mini_epochs):
        log_probs_all, values = model(obs)
        new_log_probs = log_probs_all[range(len(actions)), actions]

        # Policy loss (clipped)
        ratio = (new_log_probs - old_log_probs).exp()
        surr1 = ratio * advantages
        surr2 = torch.clamp(ratio, 1.0 - clip_eps, 1.0 + clip_eps) * advantages
        policy_loss = -torch.min(surr1, surr2).mean()

        # Value loss
        value_loss = F.mse_loss(values, returns)

        # Entropy bonus
        probs = log_probs_all.exp()
        entropy = -(probs * log_probs_all).sum(dim=-1).mean()

        loss = policy_loss + vf_coeff * value_loss - ent_coeff * entropy

        optimizer.zero_grad()
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(), max_grad_norm)
        optimizer.step()

        with torch.no_grad():
            clip_fraction = ((ratio - 1.0).abs() > clip_eps).float().mean().item()

        total_policy_loss += policy_loss.item()
        total_value_loss += value_loss.item()
        total_entropy += entropy.item()
        total_clip_fraction += clip_fraction
        n_updates += 1

    return {
        "policy_loss": total_policy_loss / n_updates,
        "value_loss": total_value_loss / n_updates,
        "entropy": total_entropy / n_updates,
        "clip_fraction": total_clip_fraction / n_updates,
    }


# ============================================================
# EVALUATION VS RANDOM
# ============================================================

def evaluate_vs_random(model: ActorCritic, num_games: int = 20,
                       max_rounds: int = 200, map_length: int = 9,
                       num_players: int = 3, pattern: str = "Kaleido") -> float:
    """Policy plays player 0; all other players act randomly."""
    import random as stdlib_random
    wins = 0
    for g in range(num_games):
        Unit._counter = 0
        Player._counter = 0
        game = Game(num_players=num_players, map_length=map_length, pattern=pattern,
                    max_rounds=max_rounds, seed=90000 + g)
        active = game.get_active_players()
        rng = stdlib_random.Random(80000 + g)

        for _ in range(max_rounds):
            # Policy player (index 0)
            if len(active) > 0 and active[0].status == "Playing":
                for unit in list(active[0].units.values()):
                    obs = build_unit_observation(unit, game)
                    obs_t = torch.tensor(obs, dtype=torch.float32)
                    action, _, _ = model.get_action_and_value(obs_t, deterministic=True)
                    apply_action(unit, action, game)
            # Remaining players act randomly
            for pi in range(1, len(active)):
                if active[pi].status == "Playing":
                    for unit in list(active[pi].units.values()):
                        unit.set_random_intent(rng)
            game.play_next_round()
            if game.status == "Over":
                break

        winner = game.get_winner()
        if winner and winner.id == active[0].id:
            wins += 1
    return wins / num_games


def evaluate_vs_aggressive(model: ActorCritic, num_games: int = 20,
                           max_rounds: int = 200, map_length: int = 9,
                           num_players: int = 3, pattern: str = "Kaleido") -> float:
    """Policy plays player 0; all other players use an aggressive heuristic."""
    import random as stdlib_random
    wins = 0
    for g in range(num_games):
        Unit._counter = 0
        Player._counter = 0
        game = Game(num_players=num_players, map_length=map_length, pattern=pattern,
                    max_rounds=max_rounds, seed=90000 + g)
        active = game.get_active_players()
        rng = stdlib_random.Random(80000 + g)

        for _ in range(max_rounds):
            # Policy player (index 0)
            if len(active) > 0 and active[0].status == "Playing":
                for unit in list(active[0].units.values()):
                    obs = build_unit_observation(unit, game)
                    obs_t = torch.tensor(obs, dtype=torch.float32)
                    action, _, _ = model.get_action_and_value(obs_t, deterministic=True)
                    apply_action(unit, action, game)
            # Remaining players use aggressive heuristic
            for pi in range(1, len(active)):
                if active[pi].status != "Playing":
                    continue
                for unit in list(active[pi].units.values()):
                    selectable = unit.get_selectable_cells_map()
                    visible = unit.get_visible_cells_map()
                    attacked = False
                    for cid, cell in selectable.items():
                        if cell.current_unit and cell.current_unit.current_player.id != unit.current_player.id:
                            unit.set_target_intent(cell)
                            attacked = True
                            break
                    if not attacked:
                        for cid, cell in visible.items():
                            if cell.current_unit and cell.current_unit.current_player.id != unit.current_player.id:
                                unit.set_target_intent(cell)
                                attacked = True
                                break
                    if not attacked:
                        unit.set_random_intent(rng)

            game.play_next_round()
            if game.status == "Over":
                break

        winner = game.get_winner()
        if winner and winner.id == active[0].id:
            wins += 1
    return wins / num_games


# ============================================================
# MAIN TRAINING LOOP
# ============================================================

def train_ppo(num_epochs: int = 500,
              games_per_epoch: int = 20,
              max_rounds: int = 200,
              map_length: int = 9,
              num_players: int = 3,
              pattern: str = "Kaleido",
              lr: float = 3e-4,
              gamma: float = 0.99,
              lam: float = 0.95,
              clip_eps: float = 0.2,
              vf_coeff: float = 0.5,
              ent_coeff: float = 0.01,
              num_mini_epochs: int = 4,
              record_every: int = 50,
              record_dir: str = "recordings",
              eval_every: int = 25,
              eval_games: int = 30,
              verbose: bool = True):

    model = ActorCritic()
    optimizer = optim.Adam(model.parameters(), lr=lr)
    os.makedirs(record_dir, exist_ok=True)

    metrics_log = []

    for epoch in range(num_epochs):
        # Collect trajectories
        all_buffers = TrajectoryBuffer()
        epoch_wins = {pi: 0 for pi in range(num_players)}
        epoch_wins[-1] = 0
        epoch_rounds = 0

        for g in range(games_per_epoch):
            seed = epoch * games_per_epoch + g
            winner_idx, buffers, rounds, _ = play_game_ppo(
                model, seed=seed, max_rounds=max_rounds, map_length=map_length,
                num_players=num_players, pattern=pattern)
            epoch_rounds += rounds
            epoch_wins[winner_idx] = epoch_wins.get(winner_idx, 0) + 1

            # Merge all players' buffers
            for pi in range(num_players):
                buf = buffers[pi]
                adv, ret = buf.compute_gae(gamma, lam)
                for i in range(len(buf)):
                    all_buffers.add(buf.obs[i], buf.actions[i], buf.log_probs[i],
                                    buf.values[i], buf.rewards[i], buf.dones[i])
                if len(buf) > 0:
                    all_buffers.rewards[-len(buf):] = buf.rewards
                    all_buffers.dones[-len(buf):] = buf.dones

        # Compute GAE on merged buffer
        advantages, returns = all_buffers.compute_gae(gamma, lam)
        if len(all_buffers) == 0:
            continue
        batch = all_buffers.get_tensors(advantages, returns)

        # PPO update
        update_metrics = ppo_update(model, optimizer, batch, clip_eps=clip_eps,
                                    vf_coeff=vf_coeff, ent_coeff=ent_coeff,
                                    num_mini_epochs=num_mini_epochs)

        avg_rounds = epoch_rounds / games_per_epoch
        m = {
            "epoch": epoch + 1,
            "avg_game_length": avg_rounds,
            **update_metrics,
        }

        # Evaluate
        if (epoch + 1) % eval_every == 0 or epoch == 0:
            wr_random = evaluate_vs_random(model, num_games=eval_games,
                                           max_rounds=max_rounds, map_length=map_length,
                                           num_players=num_players, pattern=pattern)
            wr_aggressive = evaluate_vs_aggressive(model, num_games=eval_games,
                                                   max_rounds=max_rounds, map_length=map_length,
                                                   num_players=num_players, pattern=pattern)
            m["vs_random"] = wr_random
            m["vs_aggressive"] = wr_aggressive
            if verbose:
                print(f"Epoch {epoch+1}/{num_epochs} | "
                      f"ploss={update_metrics['policy_loss']:.4f} "
                      f"vloss={update_metrics['value_loss']:.4f} "
                      f"ent={update_metrics['entropy']:.3f} "
                      f"clip={update_metrics['clip_fraction']:.2f} | "
                      f"len={avg_rounds:.0f} | "
                      f"vs_rand={wr_random:.0%} vs_aggr={wr_aggressive:.0%}")
        else:
            if verbose and (epoch + 1) % 10 == 0:
                print(f"Epoch {epoch+1}/{num_epochs} | "
                      f"ploss={update_metrics['policy_loss']:.4f} "
                      f"vloss={update_metrics['value_loss']:.4f} "
                      f"ent={update_metrics['entropy']:.3f} | "
                      f"len={avg_rounds:.0f}")

        metrics_log.append(m)

        # Record showcase
        if (epoch + 1) % record_every == 0:
            _, _, _, recorder = play_game_ppo(
                model, seed=epoch * 10000, max_rounds=max_rounds,
                map_length=map_length, num_players=num_players, pattern=pattern,
                deterministic=True, record=True)
            if recorder:
                path = os.path.join(record_dir, f"ppo_epoch_{epoch+1:04d}.jsonl")
                recorder.save(path)
                if verbose:
                    print(f"  → Saved recording: {path}")

    # Save metrics
    metrics_path = os.path.join(record_dir, "metrics.json")
    with open(metrics_path, "w") as f:
        json.dump(metrics_log, f, indent=2)

    return model, metrics_log


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Train MIN-RTS PPO agent")
    parser.add_argument("--epochs", type=int, default=500)
    parser.add_argument("--games-per-epoch", type=int, default=20)
    parser.add_argument("--max-rounds", type=int, default=200)
    parser.add_argument("--map-length", type=int, default=9)
    parser.add_argument("--num-players", type=int, default=3)
    parser.add_argument("--pattern", type=str, default="Kaleido",
                        choices=["Kaleido", "Snowflake", "Casual", "Uniform", "Empty"],
                        help="Resource placement pattern. Default: Kaleido (Snowflake + one "
                             "randomly-placed symmetric hole orbit).")
    parser.add_argument("--lr", type=float, default=3e-4)
    parser.add_argument("--gamma", type=float, default=0.99)
    parser.add_argument("--lam", type=float, default=0.95)
    parser.add_argument("--clip-eps", type=float, default=0.2)
    parser.add_argument("--record-every", type=int, default=50)
    parser.add_argument("--record-dir", type=str, default="recordings")
    parser.add_argument("--eval-every", type=int, default=25)
    parser.add_argument("--eval-games", type=int, default=30)
    args = parser.parse_args()

    t0 = time.time()
    model, metrics = train_ppo(
        num_epochs=args.epochs,
        games_per_epoch=args.games_per_epoch,
        max_rounds=args.max_rounds,
        map_length=args.map_length,
        num_players=args.num_players,
        pattern=args.pattern,
        lr=args.lr,
        gamma=args.gamma,
        lam=args.lam,
        clip_eps=args.clip_eps,
        record_every=args.record_every,
        record_dir=args.record_dir,
        eval_every=args.eval_every,
        eval_games=args.eval_games,
    )
    elapsed = time.time() - t0
    print(f"\nTraining complete in {elapsed:.1f}s")

    torch.save(model.state_dict(), "ppo_model.pt")
    print("Model saved to ppo_model.pt")

    final_rand = evaluate_vs_random(model, num_games=100, map_length=args.map_length,
                                    num_players=args.num_players, pattern=args.pattern)
    final_aggr = evaluate_vs_aggressive(model, num_games=100, map_length=args.map_length,
                                        num_players=args.num_players, pattern=args.pattern)
    print(f"Final vs random (100g): {final_rand:.0%}")
    print(f"Final vs aggressive (100g): {final_aggr:.0%}")