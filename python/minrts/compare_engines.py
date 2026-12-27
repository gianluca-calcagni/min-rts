"""
Engine comparison: run the same game on both the Python engine and the JS engine,
compare round-by-round state. Divergence means the Python engine has a bug
(JS is canonical).

Usage (from python/ directory):
    python -m minrts.compare_engines --scripts-dir /path/to/js/files --num-games 5

The JS engine is driven via server_cli.js with External players only. Both engines
start from the same seed, hence from the same map, and their units receive the same
random moves. We compare unit positions and ownership after each round (in global
coordinates, via the NDJSON recording output).
"""

import argparse
import json
import os
import random as stdlib_random
import tempfile

from .engine import Game, Unit, Player
from .js_bridge import JSGameEngine
from .coords import global_to_local, local_to_global, MapShape


# The six adjacent cells, in the local coordinates of a player
_NEIGHBORS = [(0, 1), (1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1)]


def _get_random_targets(rng: stdlib_random.Random, positions: list[tuple]) -> dict[tuple, tuple]:
    """Choose a random adjacent cell for each unit of a player. The units have different
    IDs in the two engines, so they are sorted by position (in local coordinates)."""
    targets = {}
    for x, y in sorted(positions):
        dx, dy = rng.choice(_NEIGHBORS)
        targets[(x, y)] = (x + dx, y + dy)
    return targets


def run_python_game(seed: int, action_seed: int, map_length: int, max_rounds: int,
                    num_players: int = 2, pattern: str = "Snowflake") -> list[dict]:
    """Run a game in the Python engine with random actions. Returns list of
    per-round snapshots: [{'n': round_num, 'units': [{'id','x','y','playerId'}]}, ...]."""
    Unit._counter = 0
    Player._counter = 0
    game = Game(num_players=num_players, map_length=map_length,
                pattern=pattern, max_rounds=max_rounds, seed=seed)
    rng = stdlib_random.Random(action_seed)
    active = game.get_active_players()

    snapshots = []
    # Initial snapshot
    snapshots.append(_snapshot_python(game))

    for round_num in range(max_rounds):
        for player in active:
            if player.status != "Playing":
                continue
            frame = (player.origin_x, player.origin_y, player.rotation, map_length, MapShape.Hexagon)
            units = {tuple(global_to_local(unit.current_cell.x, unit.current_cell.y, *frame)): unit
                     for unit in player.units.values()}
            for position, target in _get_random_targets(rng, list(units)).items():
                units[position].set_target_intent(game.map.get_cell(*local_to_global(*target, *frame)))
        game.play_next_round()
        snapshots.append(_snapshot_python(game))
        if game.status == "Over":
            break
    return snapshots


def _snapshot_python(game: Game) -> dict:
    units = []
    for u in game.units.values():
        units.append({
            "id": u.id,
            "x": u.current_cell.x,
            "y": u.current_cell.y,
            "playerId": u.current_player.id,
        })
    units.sort(key=lambda u: u["id"])
    return {"n": game.round_counter, "units": units}


def run_js_game(seed: int, action_seed: int, map_length: int, max_rounds: int,
                scripts_dir: str, num_players: int = 2, pattern: str = "Snowflake") -> list[dict]:
    """Run the same game in the JS engine via server_cli.js. Returns snapshots
    parsed from the NDJSON recording (global coords)."""
    players = [{"name": f"P{i+1}", "type": "External"} for i in range(num_players)]
    map_cfg = {"length": map_length, "shape": "Hexagon", "degreesOfFreedom": "hexagonal"}

    # Record to a temp file so we can read the global-coord snapshots
    with tempfile.NamedTemporaryFile(mode="w", suffix=".jsonl", delete=False) as f:
        record_path = f.name

    try:
        engine = JSGameEngine(
            players=players, map_config=map_cfg, resource_pattern=pattern,
            seed=seed, record_file=record_path, scripts_dir=scripts_dir)

        rng = stdlib_random.Random(action_seed)

        # Track each External player's units via its local-coordinate view
        # (obtained from successive RoundResults).
        player_visible_units = {pid: gi["initialState"]["visibleUnits"]
                                for pid, gi in engine.game_inits.items()}

        for _ in range(max_rounds):
            if engine.is_over:
                break
            commands_per_player = {}
            for pid, vu_list in player_visible_units.items():
                units = {(vu["x"], vu["y"]): vu["unitId"] for vu in vu_list if vu.get("isFriendly")}
                commands_per_player[pid] = [
                    {"unitId": units[position], "commandType": "Move", "targetX": target[0], "targetY": target[1]}
                    for position, target in _get_random_targets(rng, list(units)).items()
                ]

            round_results = engine.step(commands_per_player)

            # Update each player's visible unit list for the next round
            for pid, rr in round_results.items():
                player_visible_units[pid] = rr.get("visibleUnits", [])

        engine.close()

        # Parse the recording to get global-coord snapshots
        snapshots = []
        with open(record_path) as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                rec = json.loads(line)
                if rec.get("type") == "header":
                    units = sorted(rec["units"], key=lambda u: u["id"])
                    snapshots.append({"n": 0, "units": units})
                elif rec.get("type") == "round":
                    units = sorted(rec["units"], key=lambda u: u["id"])
                    snapshots.append({"n": rec["n"], "units": units})
        return snapshots
    finally:
        try:
            os.remove(record_path)
        except OSError:
            pass


def compare_snapshots(py_snaps: list[dict], js_snaps: list[dict]) -> dict:
    """Compare two sequences of snapshots. Returns stats."""
    max_len = max(len(py_snaps), len(js_snaps))
    divergence_round = None
    divergence_detail = None
    per_round_match = []

    for i in range(max_len):
        if i >= len(py_snaps) or i >= len(js_snaps):
            divergence_round = i
            divergence_detail = f"Different lengths: py={len(py_snaps)} js={len(js_snaps)}"
            per_round_match.append(False)
            break
        py = py_snaps[i]
        js = js_snaps[i]
        # Compare unit sets by (playerId, x, y) — JS and Python assign unit IDs
        # independently, so IDs won't match, but positions and ownership should.
        py_positions = sorted((u["playerId"], u["x"], u["y"]) for u in py["units"])
        js_positions = sorted((u["playerId"], u["x"], u["y"]) for u in js["units"])
        match = py_positions == js_positions
        per_round_match.append(match)
        if not match and divergence_round is None:
            divergence_round = i
            py_only = set(py_positions) - set(js_positions)
            js_only = set(js_positions) - set(py_positions)
            divergence_detail = (f"py_only={sorted(py_only)[:5]} "
                                 f"js_only={sorted(js_only)[:5]}")

    return {
        "total_rounds": min(len(py_snaps), len(js_snaps)),
        "rounds_matched": sum(per_round_match),
        "all_match": all(per_round_match) and len(py_snaps) == len(js_snaps),
        "divergence_round": divergence_round,
        "divergence_detail": divergence_detail,
    }


def main():
    parser = argparse.ArgumentParser(description="Compare Python vs JS game engines")
    parser.add_argument("--scripts-dir", required=True,
                        help="Directory containing utils.js, domain.js, "
                             "serverSideController.js, server_cli.js")
    parser.add_argument("--num-games", type=int, default=5)
    parser.add_argument("--map-length", type=int, default=5)
    parser.add_argument("--max-rounds", type=int, default=50)
    parser.add_argument("--num-players", type=int, default=2)
    parser.add_argument("--pattern", choices=["Snowflake", "Kaleido"], default="Snowflake",
                        help="Kaleido has holes in the map")
    parser.add_argument("--start-seed", type=int, default=1000)
    args = parser.parse_args()

    total_games = 0
    games_matched = 0
    for i in range(args.num_games):
        seed = args.start_seed + i
        action_seed = seed + 10000
        print(f"\nGame {i+1}/{args.num_games} (seed={seed}, action_seed={action_seed}):")

        py_snaps = run_python_game(seed=seed, action_seed=action_seed,
                                   map_length=args.map_length,
                                   max_rounds=args.max_rounds,
                                   num_players=args.num_players, pattern=args.pattern)
        js_snaps = run_js_game(seed=seed, action_seed=action_seed,
                               map_length=args.map_length,
                               max_rounds=args.max_rounds,
                               scripts_dir=args.scripts_dir,
                               num_players=args.num_players, pattern=args.pattern)

        stats = compare_snapshots(py_snaps, js_snaps)
        total_games += 1
        if stats["all_match"]:
            games_matched += 1
        print(f"  Python rounds: {len(py_snaps)}, JS rounds: {len(js_snaps)}")
        print(f"  Rounds matched: {stats['rounds_matched']}/{stats['total_rounds']}")
        if stats["all_match"]:
            print(f"  ✓ All rounds identical")
        else:
            print(f"  ✗ First divergence at round {stats['divergence_round']}")
            print(f"    {stats['divergence_detail']}")

    print(f"\n=== Summary: {games_matched}/{total_games} games fully matched ===")


if __name__ == "__main__":
    main()
