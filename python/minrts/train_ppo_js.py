"""
PPO training for MIN-RTS using the canonical JS engine via server_cli.js.

This is the JS-engine counterpart of train_ppo.py. The training loop, loss,
and network architecture are identical — only the game rollout is replaced.
All the games are played on a private server; all players are of type
"External" so the agent drives them via SubmitCommands.

Performance note: each round is a round-trip to the server for each player.
Use for validation and final runs, not rapid prototyping.

Usage:
    python -m minrts.train_ppo_js --scripts-dir /path/to/js/files \\
        --epochs 100 --games-per-epoch 8 --map-length 9 --num-players 2
"""

import argparse
import json
import os
import time
import torch
import torch.optim as optim

from .engine import Game, Unit, Player  # only for seed-reset counters (unused by JS bridge but harmless)
from .observation import build_unit_observation, apply_action
from .js_bridge import JSGameEngine
from .train_ppo import (
    ActorCritic, TrajectoryBuffer, ppo_update,
    evaluate_vs_random, evaluate_vs_aggressive,  # Python-engine evals; also usable for comparison
)


# ============================================================
# JS-ENGINE OBSERVATION BUILDER
# ============================================================
#
# The Python observation.py reads from live Python `Unit`/`Game` objects.
# The JS engine emits RoundResult/GameInit messages (see ARCHITECTURE.md §1);
# we rebuild the same 140-dim observation vector from those JSON messages.
#
# The code of observation.py cannot be reused, because it reads the attributes of
# those objects: we reproduce the same features from the JSON payload below.

# Hex neighbor offsets, clockwise from North — matches Cell._get_cells_with_distance(1)
_RING1 = [(0, 1), (1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1)]
# Ring-2 offsets (12 cells), clockwise from North — matches _get_cells_with_distance(2)
_RING2 = [
    (-1, 2), (0, 2),                      # North (2)
    (1, 1), (2, 0),                       # NE (2)
    (2, -1), (2, -2),                     # SE (2)
    (1, -2), (0, -2),                     # South (2)
    (-1, -1), (-2, 0),                    # SW (2)
    (-2, 1), (-2, 2),                     # NW (2)
]

_DIR_TO_LOCAL_IDX = {
    "north-east": 0, "east": 1, "south-east": 2,
    "south-west": 3, "west": 4, "north-west": 5,
}


def build_observation_from_round_result(
    unit_info: dict,
    round_result: dict,
    hole_cells_set: set,
    previous_round_result: dict = None,
) -> list[float]:
    """Build a 140-dim observation vector from a single JS RoundResult message.

    Args:
        unit_info: one entry from round_result["visibleUnits"] where isFriendly=True
                   (the unit we're building observation for). Must include x, y, unitId.
        round_result: the latest RoundResult for this player (local coords).
        hole_cells_set: set of hole cell IDs as "x,y" strings (from GameInit.holeCells).
        previous_round_result: the prior RoundResult for this player, used to source
                               the direction of the unit's previous intent. May be None.
    """
    ux, uy = unit_info["x"], unit_info["y"]
    visible_cell_ids = set(round_result.get("visibleCells", []))

    # Map cell_id → unit entry for fast lookup
    cell_to_unit = {}
    for vu in round_result.get("visibleUnits", []):
        cell_to_unit[f"{vu['x']},{vu['y']}"] = vu

    # Intent features: both friendly and enemy intent-toward-cell, from PREVIOUS round.
    # The JS engine sends events[] with fromX/fromY/toX/toY; use prev round's events
    # as the "what did others do last turn" signal.
    friendly_intent_cells = set()
    enemy_intent_cells = set()
    if previous_round_result is not None:
        for ev in previous_round_result.get("events", []):
            to_id = f"{ev['toX']},{ev['toY']}"
            # The event unit's ownership is in the unit snapshot of the previous round.
            # We approximate friendliness via the visibility of the event's fromX/fromY
            # in the current round: if the moving unit ended up as a friendly visible
            # unit, the intent was ours. This is imperfect for units that changed
            # ownership, but good enough as an observation feature.
            ev_unit_id = ev.get("unitId")
            ev_unit = next((u for u in round_result.get("visibleUnits", [])
                            if u["unitId"] == ev_unit_id), None)
            if ev_unit and ev_unit.get("isFriendly"):
                friendly_intent_cells.add(to_id)
            elif ev_unit:
                enemy_intent_cells.add(to_id)

    # Build observation: 19 cells × 7 features + 7 direction one-hot = 140
    # Cell ordering: [self, ring1 (6), ring2 (12)] — matches Python's _get_observation_cells.
    # NOTE on rotation: observation.py rotates ring ordering by player.rotation so the
    # policy sees a player-local frame. The JS RoundResult coordinates are ALREADY in
    # the player's local frame (the server translated them), so we do NOT rotate again.
    obs_cells = [(0, 0)]
    obs_cells.extend(_RING1)
    obs_cells.extend(_RING2)

    features = []
    for dx, dy in obs_cells:
        cx, cy = ux + dx, uy + dy
        cell_id = f"{cx},{cy}"

        is_hole = cell_id in hole_cells_set
        is_visible = cell_id in visible_cell_ids or (dx == 0 and dy == 0)
        other_unit = cell_to_unit.get(cell_id)

        if is_hole:
            features.extend([0, 0, 0, 1, 0, 0, 0])
        elif not is_visible:
            features.extend([0, 0, 0, 0, 1, 0, 0])
        else:
            fi = 1.0 if cell_id in friendly_intent_cells else 0.0
            ei = 1.0 if cell_id in enemy_intent_cells else 0.0
            if other_unit is None:
                features.extend([1, 0, 0, 0, 0, fi, ei])
            elif other_unit.get("isFriendly"):
                features.extend([0, 1, 0, 0, 0, fi, ei])
            else:
                features.extend([0, 0, 1, 0, 0, fi, ei])

    # Direction one-hot: look up THIS unit's previous intent direction in events[].
    # The JS RoundResult events[] already contains local-frame directions.
    direction_onehot = [0.0] * 7
    unit_id = unit_info["unitId"]
    prev_dir_slot = 0  # default: hold
    if previous_round_result is not None:
        for ev in previous_round_result.get("events", []):
            if ev.get("unitId") == unit_id:
                d = ev.get("direction")
                if d in _DIR_TO_LOCAL_IDX:
                    prev_dir_slot = _DIR_TO_LOCAL_IDX[d] + 1  # +1 because slot 0 is hold
                break
    direction_onehot[prev_dir_slot] = 1.0
    features.extend(direction_onehot)

    assert len(features) == 140, f"Expected 140 features, got {len(features)}"
    return features


def action_to_command(unit_info: dict, action: int) -> dict:
    """Convert an action index (0-6) to a JS SubmitCommands command dict.
    Action 0 = Hold; 1-6 = move in a local direction (NE, E, SE, SW, W, NW)."""
    if action == 0:
        return {"unitId": unit_info["unitId"], "commandType": "Hold",
                "targetX": unit_info["x"], "targetY": unit_info["y"]}
    dx, dy = _RING1[action - 1]
    return {
        "unitId": unit_info["unitId"],
        "commandType": "Move",
        "targetX": unit_info["x"] + dx,
        "targetY": unit_info["y"] + dy,
    }


# ============================================================
# GAME PLAYING VIA JS ENGINE
# ============================================================

def play_game_js(model: ActorCritic, seed: int, scripts_dir: str,
                 max_rounds: int = 100, map_length: int = 9,
                 num_players: int = 2, deterministic: bool = False,
                 record_file: str = None):
    """Play one self-play game using the JS engine. Returns (winner_idx, buffers, rounds)."""
    players_cfg = [{"name": f"P{i+1}", "type": "External"} for i in range(num_players)]
    map_cfg = {"length": map_length, "shape": "Hexagon", "degreesOfFreedom": "hexagonal"}

    engine = JSGameEngine(
        players=players_cfg, map_config=map_cfg, resource_pattern="Kaleido",
        seed=seed, record_file=record_file, scripts_dir=scripts_dir,
    )

    ext_ids = list(engine.game_inits.keys())
    n = len(ext_ids)
    buffers = {pi: TrajectoryBuffer() for pi in range(n)}

    # Hole cells per player (from GameInit)
    hole_cells_per_player = {
        pid: set(gi.get("holeCells", [])) for pid, gi in engine.game_inits.items()
    }

    # Per-player tracking: current RoundResult and previous RoundResult
    current_rr = {pid: gi["initialState"] for pid, gi in engine.game_inits.items()}
    previous_rr = {pid: None for pid in ext_ids}

    rounds = 0
    try:
        while not engine.is_over and rounds < max_rounds:
            steps_this_round = {pi: 0 for pi in range(n)}
            commands_per_player = {}

            for pi, pid in enumerate(ext_ids):
                rr = current_rr[pid]
                prev_rr = previous_rr[pid]
                holes = hole_cells_per_player[pid]
                cmds = []
                friendlies = [u for u in rr.get("visibleUnits", []) if u.get("isFriendly")]
                for unit_info in friendlies:
                    obs = build_observation_from_round_result(
                        unit_info, rr, holes, prev_rr)
                    obs_t = torch.tensor(obs, dtype=torch.float32)
                    action, log_prob, value = model.get_action_and_value(
                        obs_t, deterministic=deterministic)
                    buffers[pi].add(obs_t, action, log_prob, value)
                    cmds.append(action_to_command(unit_info, action))
                    steps_this_round[pi] += 1
                commands_per_player[pid] = cmds

            round_results = engine.step(commands_per_player)
            rounds += 1

            # Per-round shaping reward: #controlled_units - 0.1 * rounds
            for pi, pid in enumerate(ext_ids):
                n_steps = steps_this_round[pi]
                if n_steps > 0:
                    unit_count = round_results[pid].get("playerStats", {}) \
                                                 .get("playerUnitCount", 0)
                    shaping = unit_count - 0.1 * rounds
                    per_unit_reward = shaping / n_steps
                    for i in range(n_steps):
                        buffers[pi].rewards[-(i + 1)] += per_unit_reward

            previous_rr = current_rr
            current_rr = round_results

        # Determine winner and apply terminal bonus
        winner_idx = -1
        if engine.winner_player_id is not None and engine.winner_player_id in ext_ids:
            winner_idx = ext_ids.index(engine.winner_player_id)

        for pi in range(n):
            buf = buffers[pi]
            if len(buf) > 0:
                if winner_idx == pi:
                    buf.rewards[-1] += 100.0
                elif winner_idx == -1:
                    pass  # draw
                else:
                    buf.rewards[-1] -= 100.0
                buf.dones[-1] = True
    finally:
        engine.close()

    return winner_idx, buffers, rounds


# ============================================================
# MAIN TRAINING LOOP
# ============================================================

def train_ppo_js(
    scripts_dir: str,
    num_epochs: int = 200,
    games_per_epoch: int = 8,
    max_rounds: int = 100,
    map_length: int = 9,
    num_players: int = 2,
    lr: float = 3e-4,
    gamma: float = 0.99,
    lam: float = 0.95,
    clip_eps: float = 0.2,
    vf_coeff: float = 0.5,
    ent_coeff: float = 0.01,
    num_mini_epochs: int = 4,
    record_every: int = 25,
    record_dir: str = "recordings",
    eval_every: int = 25,
    eval_games: int = 10,
    verbose: bool = True,
):
    """Run PPO self-play training using the JS engine via server_cli.js."""
    model = ActorCritic()
    optimizer = optim.Adam(model.parameters(), lr=lr)
    os.makedirs(record_dir, exist_ok=True)
    metrics_log = []

    for epoch in range(num_epochs):
        all_buffers = TrajectoryBuffer()
        epoch_wins = {pi: 0 for pi in range(num_players)}
        epoch_wins[-1] = 0
        epoch_rounds = 0

        for g in range(games_per_epoch):
            seed = epoch * games_per_epoch + g
            winner_idx, buffers, rounds = play_game_js(
                model, seed=seed, scripts_dir=scripts_dir,
                max_rounds=max_rounds, map_length=map_length,
                num_players=num_players,
            )
            epoch_rounds += rounds
            epoch_wins[winner_idx] = epoch_wins.get(winner_idx, 0) + 1

            for pi in range(num_players):
                buf = buffers[pi]
                if len(buf) == 0:
                    continue
                for i in range(len(buf)):
                    all_buffers.add(buf.obs[i], buf.actions[i], buf.log_probs[i],
                                    buf.values[i], buf.rewards[i], buf.dones[i])
                all_buffers.rewards[-len(buf):] = buf.rewards
                all_buffers.dones[-len(buf):] = buf.dones

        if len(all_buffers) == 0:
            continue
        advantages, returns = all_buffers.compute_gae(gamma, lam)
        batch = all_buffers.get_tensors(advantages, returns)
        update_metrics = ppo_update(
            model, optimizer, batch,
            clip_eps=clip_eps, vf_coeff=vf_coeff, ent_coeff=ent_coeff,
            num_mini_epochs=num_mini_epochs,
        )

        avg_rounds = epoch_rounds / games_per_epoch
        m = {"epoch": epoch + 1, "avg_game_length": avg_rounds, **update_metrics}

        if (epoch + 1) % eval_every == 0 or epoch == 0:
            # Eval against Python-engine random/aggressive (same observation encoding,
            # so the model transfers). Uses the Python engine for speed.
            wr_random = evaluate_vs_random(
                model, num_games=eval_games, max_rounds=max_rounds,
                map_length=map_length, num_players=num_players,
            )
            wr_aggressive = evaluate_vs_aggressive(
                model, num_games=eval_games, max_rounds=max_rounds,
                map_length=map_length, num_players=num_players,
            )
            m["vs_random"] = wr_random
            m["vs_aggressive"] = wr_aggressive
            if verbose:
                print(f"Epoch {epoch+1}/{num_epochs} | "
                      f"ploss={update_metrics['policy_loss']:.4f} "
                      f"vloss={update_metrics['value_loss']:.4f} "
                      f"ent={update_metrics['entropy']:.3f} | "
                      f"len={avg_rounds:.0f} | "
                      f"vs_rand={wr_random:.0%} vs_aggr={wr_aggressive:.0%}")
        elif verbose and (epoch + 1) % 5 == 0:
            print(f"Epoch {epoch+1}/{num_epochs} | "
                  f"ploss={update_metrics['policy_loss']:.4f} "
                  f"ent={update_metrics['entropy']:.3f} | "
                  f"len={avg_rounds:.0f}")

        metrics_log.append(m)

        if (epoch + 1) % record_every == 0:
            record_path = os.path.join(record_dir, f"js_ppo_epoch_{epoch+1:04d}.jsonl")
            play_game_js(
                model, seed=epoch * 10000, scripts_dir=scripts_dir,
                max_rounds=max_rounds, map_length=map_length,
                num_players=num_players,
                deterministic=True, record_file=record_path,
            )
            if verbose:
                print(f"  → Saved recording: {record_path}")

    metrics_path = os.path.join(record_dir, "metrics_js.json")
    with open(metrics_path, "w") as f:
        json.dump(metrics_log, f, indent=2)
    return model, metrics_log


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train MIN-RTS PPO via JS engine")
    parser.add_argument("--scripts-dir", required=True,
                        help="Directory containing utils.js, domain.js, "
                             "serverSideController.js, server_cli.js")
    parser.add_argument("--epochs", type=int, default=200)
    parser.add_argument("--games-per-epoch", type=int, default=8)
    parser.add_argument("--max-rounds", type=int, default=100)
    parser.add_argument("--map-length", type=int, default=9)
    parser.add_argument("--num-players", type=int, default=2)
    parser.add_argument("--lr", type=float, default=3e-4)
    parser.add_argument("--gamma", type=float, default=0.99)
    parser.add_argument("--lam", type=float, default=0.95)
    parser.add_argument("--clip-eps", type=float, default=0.2)
    parser.add_argument("--record-every", type=int, default=25)
    parser.add_argument("--record-dir", type=str, default="recordings")
    parser.add_argument("--eval-every", type=int, default=25)
    parser.add_argument("--eval-games", type=int, default=10)
    args = parser.parse_args()

    t0 = time.time()
    model, metrics = train_ppo_js(
        scripts_dir=args.scripts_dir,
        num_epochs=args.epochs,
        games_per_epoch=args.games_per_epoch,
        max_rounds=args.max_rounds,
        map_length=args.map_length,
        num_players=args.num_players,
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
    torch.save(model.state_dict(), "ppo_model_js.pt")
    print("Model saved to ppo_model_js.pt")
