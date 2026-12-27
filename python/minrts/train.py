"""
REINFORCE training loop for MIN-RTS.
Self-play: one shared policy controls both players.
"""

import os
import time
import torch
import torch.optim as optim
from typing import Optional

from .engine import Game, Player, Unit
from .observation import build_unit_observation, apply_action
from .policy import PolicyNetwork
from .recording import GameRecorder


def play_game(policy: PolicyNetwork, seed: int, max_rounds: int = 100,
              map_length: int = 9, deterministic: bool = False,
              record: bool = False):
    """Play one game using the policy for both players.

    Returns:
        winner_idx: 0 or 1 (player index), or -1 for draw
        log_probs_by_player: {0: [log_probs...], 1: [log_probs...]}
        round_count: number of rounds played
        recorder: GameRecorder if record=True, else None
    """
    Unit._counter = 0
    Player._counter = 0
    game = Game(num_players=2, map_length=map_length, pattern="Kaleido",
                max_rounds=max_rounds, seed=seed)
    active = game.get_active_players()

    recorder = None
    if record:
        recorder = GameRecorder()
        recorder.record_header(game)

    log_probs_by_player = {0: [], 1: []}

    for round_num in range(max_rounds):
        # Collect observations and choose actions for each player
        for pi, player in enumerate(active):
            if player.status != "Playing":
                continue
            for unit in list(player.units.values()):
                obs = build_unit_observation(unit, game)
                obs_tensor = torch.tensor(obs, dtype=torch.float32)
                action, log_prob = policy.get_action(obs_tensor, deterministic=deterministic)
                log_probs_by_player[pi].append(log_prob)
                apply_action(unit, action, game)

        game.play_next_round()

        if record:
            recorder.record_round(game, game._previous_round)

        if game.status == "Over":
            break

    # Determine winner
    winner = game.get_winner()
    if winner is None:
        winner_idx = -1
    else:
        winner_idx = active.index(winner) if winner in active else -1

    return winner_idx, log_probs_by_player, game.round_counter, recorder


def compute_returns(num_steps: int, reward: float, gamma: float = 0.99):
    """Compute discounted returns for a trajectory.
    reward is applied at the final step, discounted backwards."""
    returns = []
    R = 0.0
    for t in range(num_steps - 1, -1, -1):
        R = reward + gamma * R
        returns.insert(0, R)
        reward = 0.0  # Only terminal reward
    return returns


def train(num_epochs: int = 500,
          games_per_epoch: int = 20,
          max_rounds: int = 100,
          map_length: int = 9,
          lr: float = 3e-4,
          gamma: float = 0.99,
          record_every: int = 100,
          record_dir: str = "recordings",
          eval_every: int = 25,
          eval_games: int = 20,
          verbose: bool = True):
    """Main REINFORCE training loop.

    Args:
        num_epochs: number of training epochs
        games_per_epoch: self-play games per epoch
        max_rounds: max rounds per game
        map_length: hex map length
        lr: learning rate
        gamma: discount factor
        record_every: record a showcase game every N epochs
        record_dir: directory for .jsonl recordings
        eval_every: evaluate vs random every N epochs
        eval_games: number of games for evaluation
        verbose: print progress
    """
    policy = PolicyNetwork()
    optimizer = optim.Adam(policy.parameters(), lr=lr)

    os.makedirs(record_dir, exist_ok=True)

    stats = {
        "epoch": [],
        "loss": [],
        "win_rate_vs_random": [],
        "avg_game_length": [],
    }

    for epoch in range(num_epochs):
        epoch_loss = 0.0
        epoch_rounds = 0
        epoch_wins = {0: 0, 1: 0, -1: 0}

        all_log_probs = []
        all_returns = []

        for g in range(games_per_epoch):
            seed = epoch * games_per_epoch + g
            winner_idx, log_probs_by_player, rounds, _ = play_game(
                policy, seed=seed, max_rounds=max_rounds, map_length=map_length)

            epoch_rounds += rounds
            epoch_wins[winner_idx] = epoch_wins.get(winner_idx, 0) + 1

            # Compute returns for each player
            for pi in [0, 1]:
                lps = log_probs_by_player[pi]
                if len(lps) == 0:
                    continue
                if winner_idx == pi:
                    reward = 1.0
                elif winner_idx == -1:
                    reward = 0.0
                else:
                    reward = -1.0
                returns = compute_returns(len(lps), reward, gamma)
                all_log_probs.extend(lps)
                all_returns.extend(returns)

        # Policy gradient update
        if all_log_probs:
            log_probs_t = torch.stack(all_log_probs)
            returns_t = torch.tensor(all_returns, dtype=torch.float32)
            # Normalize returns
            if returns_t.std() > 1e-8:
                returns_t = (returns_t - returns_t.mean()) / (returns_t.std() + 1e-8)
            loss = -(log_probs_t * returns_t).mean()
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
            epoch_loss = loss.item()

        avg_rounds = epoch_rounds / games_per_epoch if games_per_epoch > 0 else 0

        # Record stats
        stats["epoch"].append(epoch)
        stats["loss"].append(epoch_loss)
        stats["avg_game_length"].append(avg_rounds)

        # Evaluate vs random
        if (epoch + 1) % eval_every == 0 or epoch == 0:
            wr = evaluate_vs_random(policy, num_games=eval_games,
                                    max_rounds=max_rounds, map_length=map_length)
            stats["win_rate_vs_random"].append(wr)
            if verbose:
                print(f"Epoch {epoch+1}/{num_epochs} | loss={epoch_loss:.4f} | "
                      f"avg_len={avg_rounds:.0f} | vs_random={wr:.1%}")
        else:
            stats["win_rate_vs_random"].append(None)
            if verbose and (epoch + 1) % 10 == 0:
                print(f"Epoch {epoch+1}/{num_epochs} | loss={epoch_loss:.4f} | "
                      f"avg_len={avg_rounds:.0f}")

        # Record showcase game
        if (epoch + 1) % record_every == 0:
            _, _, _, recorder = play_game(
                policy, seed=epoch * 10000, max_rounds=max_rounds,
                map_length=map_length, deterministic=True, record=True)
            if recorder:
                path = os.path.join(record_dir, f"epoch_{epoch+1:04d}.jsonl")
                recorder.save(path)
                if verbose:
                    print(f"  → Saved recording: {path}")

    return policy, stats


def evaluate_vs_random(policy: PolicyNetwork, num_games: int = 20,
                       max_rounds: int = 100, map_length: int = 9) -> float:
    """Evaluate policy vs random. Policy plays player 0, random plays player 1.

    Returns win rate for the policy player.
    """
    import random as stdlib_random

    wins = 0
    for g in range(num_games):
        Unit._counter = 0
        Player._counter = 0
        game = Game(num_players=2, map_length=map_length, pattern="Kaleido",
                    max_rounds=max_rounds, seed=90000 + g)
        active = game.get_active_players()
        rng = stdlib_random.Random(80000 + g)

        for round_num in range(max_rounds):
            # Policy player (index 0)
            if active[0].status == "Playing":
                for unit in list(active[0].units.values()):
                    obs = build_unit_observation(unit, game)
                    obs_tensor = torch.tensor(obs, dtype=torch.float32)
                    action, _ = policy.get_action(obs_tensor, deterministic=True)
                    apply_action(unit, action, game)

            # Random player (index 1)
            if active[1].status == "Playing":
                for unit in list(active[1].units.values()):
                    unit.set_random_intent(rng)

            game.play_next_round()
            if game.status == "Over":
                break

        winner = game.get_winner()
        if winner is not None and winner.id == active[0].id:
            wins += 1

    return wins / num_games


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Train MIN-RTS REINFORCE agent")
    parser.add_argument("--epochs", type=int, default=500)
    parser.add_argument("--games-per-epoch", type=int, default=20)
    parser.add_argument("--max-rounds", type=int, default=100)
    parser.add_argument("--map-length", type=int, default=9)
    parser.add_argument("--lr", type=float, default=3e-4)
    parser.add_argument("--gamma", type=float, default=0.99)
    parser.add_argument("--record-every", type=int, default=100)
    parser.add_argument("--record-dir", type=str, default="recordings")
    parser.add_argument("--eval-every", type=int, default=25)
    parser.add_argument("--eval-games", type=int, default=20)
    args = parser.parse_args()

    t0 = time.time()
    policy, stats = train(
        num_epochs=args.epochs,
        games_per_epoch=args.games_per_epoch,
        max_rounds=args.max_rounds,
        map_length=args.map_length,
        lr=args.lr,
        gamma=args.gamma,
        record_every=args.record_every,
        record_dir=args.record_dir,
        eval_every=args.eval_every,
        eval_games=args.eval_games,
    )
    elapsed = time.time() - t0
    print(f"\nTraining complete in {elapsed:.1f}s")

    # Save model
    torch.save(policy.state_dict(), "policy.pt")
    print("Model saved to policy.pt")

    # Final evaluation
    final_wr = evaluate_vs_random(policy, num_games=100, map_length=args.map_length)
    print(f"Final win rate vs random (100 games): {final_wr:.1%}")
