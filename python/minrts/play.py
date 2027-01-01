"""
A computer player that joins the games of a MIN-RTS server, as any other player does.
It plays with a trained model, or randomly if there is none.

Usage (from the folder python/):
    node ../server_cli.js players=Human,External          # the host lets a person play against an AI
    python -m minrts.play --model ../modules/standard/ppo_model.pt    # the AI takes its seat

The option "players" of the server decides who can play: "External" is the type of this player.
"""

import argparse
import random

from .connection import ConnectionLost, Seat
from .observation import Observer


class RandomPolicy:
    """Each unit either holds or goes to a random adjacent cell."""

    def choose(self, observations: list) -> list:
        return [random.randrange(7) for _ in observations]


class ModelPolicy:
    """Each unit follows a model trained by train_ppo.py."""

    def __init__(self, model_file: str, is_deterministic: bool):
        # PyTorch is needed by the trained models only
        from .policy import ActorCritic
        self._is_deterministic = is_deterministic
        self._model = ActorCritic.load(model_file)

    def choose(self, observations: list) -> list:
        return self._model.act(observations, self._is_deterministic)[0].tolist()


def play_game(address: str, game_id: str, name: str, policy) -> dict:
    """Play one game until the end. Returns the message GameOver."""
    seat = Seat(address, game_id=game_id, name=name)
    print(f"Playing the game {seat.game_id} as {seat.player_id}", flush=True)
    try:
        observer = Observer(seat.game_init)
        while seat.game_over is None:
            units = [unit for unit in seat.state["visibleUnits"] if unit["isFriendly"]]
            actions = policy.choose([observer.observe(unit) for unit in units])
            seat.submit([observer.get_command(unit, action) for unit, action in zip(units, actions)])
            observer.update(seat.wait_round())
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
