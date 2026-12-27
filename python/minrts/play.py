"""
A computer player that joins the games of a MIN-RTS server, as any other player does.
It plays with a trained model, or randomly if there is none.

Usage (from the folder python/):
    node ../server_cli.js players=Human,External          # the host lets a person play against an AI
    python -m minrts.play --model ppo_model.pt            # the AI takes its seat

The option "players" of the server decides who can play: "External" is the type of this player.
"""

import argparse
import random

from .connection import ConnectionLost, Seat

# Steps towards the adjacent cells, clockwise from North, in local coordinates
_STEPS = [(0, 1), (1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1)]


class RandomPolicy:
    """Each unit either holds or goes to a random adjacent cell."""

    def get_commands(self, state: dict, previous_state: dict, holes: set) -> list:
        commands = []
        for unit in state["visibleUnits"]:
            step = random.choice([None] + _STEPS)
            if unit["isFriendly"] and step:
                commands.append({"unitId": unit["unitId"], "commandType": "Move",
                                 "targetX": unit["x"] + step[0], "targetY": unit["y"] + step[1]})
        return commands


class ModelPolicy:
    """Each unit follows a model trained by train_ppo.py or train_ppo_js.py."""

    def __init__(self, model_file: str, is_deterministic: bool):
        # PyTorch is needed by the trained models only
        import torch
        from . import train_ppo_js
        self._torch = torch
        self._encoder = train_ppo_js
        self._is_deterministic = is_deterministic
        self._model = train_ppo_js.ActorCritic()
        self._model.load_state_dict(torch.load(model_file, map_location="cpu"))
        self._model.eval()

    def get_commands(self, state: dict, previous_state: dict, holes: set) -> list:
        commands = []
        with self._torch.no_grad():
            for unit in state["visibleUnits"]:
                if not unit["isFriendly"]:
                    continue
                observation = self._encoder.build_observation_from_round_result(
                    unit, state, holes, previous_state)
                action, _, _ = self._model.get_action_and_value(
                    self._torch.tensor(observation, dtype=self._torch.float32),
                    deterministic=self._is_deterministic)
                commands.append(self._encoder.action_to_command(unit, action))
        return commands


def play_game(address: str, game_id: str, name: str, policy) -> dict:
    """Play one game until the end. Returns the message GameOver."""
    seat = Seat(address, game_id=game_id, name=name)
    print(f"Playing the game {seat.game_id} as {seat.player_id}", flush=True)
    try:
        # The holes may be unknown until some unit sees them
        holes = set(seat.game_init["holeCells"])
        previous_state = None
        while seat.game_over is None:
            state = seat.state
            seat.submit(policy.get_commands(state, previous_state, holes))
            holes.update(seat.wait_round()["visibleHoles"])
            previous_state = state
        return seat.game_over
    finally:
        seat.close()


def main():
    parser = argparse.ArgumentParser(description="Play on a MIN-RTS server")
    parser.add_argument("--server", default="localhost:8080", help="address of the server")
    parser.add_argument("--game", help="ID of the game to join (any available game by default)")
    parser.add_argument("--name", help="name of this player, for the host and for the recordings")
    parser.add_argument("--model", help="file of a trained model (random moves by default)")
    parser.add_argument("--deterministic", action="store_true",
                        help="always choose the best action of the model, instead of a likely one")
    parser.add_argument("--games", type=int, default=1, help="number of games to play")
    args = parser.parse_args()

    policy = ModelPolicy(args.model, args.deterministic) if args.model else RandomPolicy()
    try:
        for _ in range(args.games):
            game_over = play_game(args.server, args.game, args.name, policy)
            print(f"{game_over['result']} at round {game_over['finalStats']['roundsPlayed']}", flush=True)
    except (ConnectionLost, OSError) as error:
        raise SystemExit(f"Disconnected: {error}")
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
