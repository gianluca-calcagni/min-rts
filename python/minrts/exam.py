"""
The exam of a trained model: how strong it is, and how it behaves.

All the models take the same exam, next to the model of their module, so that anybody can
compare them. The report is a table, ready for the README of an experiment.

Usage (from the folder python/):
    python -m minrts.exam ../modules/standard/trainings/my-model/ppo_model.pt
    python -m minrts.exam ../modules/facing/trainings/my-model/ppo_model.pt module=facing front=3

The arguments without dashes are the options of the server (see README.md): they should be
those of the training. With the default numbers it takes some minutes.
"""

import argparse
import json
import os
import tempfile
import time

import numpy as np
import torch

from .game_batch import OVER, PLAYING, VICTORY, GameBatch
from .modules import MODULES
from .policy import ActorCritic

_SEED = 80_000_000  # far from the seeds of the trainings, and from those of their evaluations
_HUNTERS = 6
_HUNT_ROUNDS = 200
_START_ROUNDS = 20
_SELF_PLAY_ROUNDS = 300


def get_share(successes: int, total: int) -> str:
    """A share with its margin: the true one is within it 95 times out of 100 (Wilson, 1927)."""
    z, share = 1.96, successes / total
    center = (share + z * z / (2 * total)) / (1 + z * z / total)
    margin = z * np.sqrt(share * (1 - share) / total + z * z / (4 * total * total)) / (1 + z * z / total)
    return f"{100 * share:.0f}% ({100 * max(0, center - margin):.0f}–{100 * min(1, center + margin):.0f}%)"


def play_first_games(batch: GameBatch, choose, rounds: int):
    """Play the first game of each place until it ends. After each round it gives the state
    before it, the actions, the state after it, and which games were still being played."""
    is_playing = np.ones(len(batch.state.outcomes), dtype=bool)
    for _ in range(rounds):
        state = batch.state
        actions = choose(state)
        next_state = batch.step(actions)
        yield state, actions, next_state, is_playing.copy()
        is_playing &= next_state.outcomes == PLAYING
        if not is_playing.any():
            return


def measure_strength(model: ActorCritic, opponent: str, games: int, rounds: int, workers: int, options: dict) -> dict:
    """Games of the model against two equal computer players."""
    wins, units = 0, np.zeros(games)
    options = {**options, "players": f"External,{opponent},{opponent}"}
    with GameBatch(games, workers, rounds, options) as batch:
        for index, (_, _, state, is_playing) in enumerate(play_first_games(batch, lambda s: model.act(s.observations)[0], rounds)):
            wins += int((is_playing & (state.outcomes == OVER) & (state.results[:, 0] == VICTORY)).sum())
            if index < _START_ROUNDS:
                units[is_playing] = state.unit_counts[is_playing, 0]
    return {f"Victories against two `{opponent}`": get_share(wins, games),
            f"Units after {_START_ROUNDS} rounds, against two `{opponent}`": f"{units.mean():.1f}"}


def write_hunts(file_name: str, hunts: int) -> None:
    """Write the positions of some hunts: a lone unit, and its hunters from 3 to 6 steps away,
    on a map without holes."""
    rng = np.random.default_rng(1)
    cells = [(x, y) for x in range(-6, 7) for y in range(-6, 7) if 3 <= max(abs(x), abs(y), abs(x + y)) <= 6]
    with open(file_name, "w", encoding="utf-8") as file:
        for _ in range(hunts):
            hunters = [cells[index] for index in rng.choice(len(cells), _HUNTERS, replace=False)]
            units = [{"x": 0, "y": 0, "playerId": "p2"}] + [{"x": x, "y": y, "playerId": "p1"} for x, y in hunters]
            file.write(json.dumps({"type": "header", "holeCells": [], "units": units, "config": {
                "length": 9, "shape": "Hexagon", "degreesOfFreedom": "hexagonal"}}) + "\n")


def measure_hunts(hunter: ActorCritic, prey: ActorCritic, hunts: int, options: dict) -> str:
    """How many times six units catch a lone one, which is as fast as them. It takes cooperation."""
    def choose(state):
        actions = hunter.act(state.observations)[0]
        is_prey = state.players == 1
        actions[is_prey] = prey.act(state.observations[is_prey])[0] if is_prey.any() else 0
        return actions

    caught = 0
    with tempfile.TemporaryDirectory() as folder:
        file_name = os.path.join(folder, "hunts.jsonl")
        write_hunts(file_name, hunts)
        options = {**options, "players": "External,External", "positions": file_name, "seed": 0}
        with GameBatch(hunts, 1, _HUNT_ROUNDS, options) as batch:
            for _, _, state, is_playing in play_first_games(batch, choose, _HUNT_ROUNDS):
                caught += int((is_playing & (state.outcomes == OVER) & (state.results[:, 0] == VICTORY)).sum())
    return get_share(caught, hunts)


def measure_habits(model: ActorCritic, games: int, workers: int, options: dict) -> dict:
    """How the units behave when the model plays against itself."""
    ended = units = friends = lone_units = captures = attacks = defences = holds = 0
    options = {**options, "players": "External,External,External"}
    with GameBatch(games, workers, _SELF_PLAY_ROUNDS, options) as batch:
        for state, actions, next_state, is_playing in play_first_games(
                batch, lambda s: model.act(s.observations)[0], _SELF_PLAY_ROUNDS):
            ended += int((is_playing & (next_state.outcomes == OVER)).sum())
            rows = np.nonzero(is_playing[state.games])[0]
            # Each cell has seven numbers, and the first cell is the one of the unit itself
            cells = state.observations[rows, :7 * 7].reshape(-1, 7, 7)
            friends_nearby = cells[:, 1:, 1].sum(axis=1)
            targets = cells[np.arange(len(rows)), actions[rows]]
            units += len(rows)
            friends += int(friends_nearby.sum())
            lone_units += int((friends_nearby == 0).sum())
            holds += int((actions[rows] == 0).sum())
            attacks += int(((actions[rows] > 0) & (targets[:, 2] == 1)).sum())
            defences += int(((actions[rows] > 0) & (targets[:, 1] == 1)).sum())
            # A unit of a player that belongs to another one was captured
            size = 1 + int(max(state.units.max(), next_state.units.max()))
            owners = np.full(len(is_playing) * size, -1)
            goes_on = next_state.outcomes[next_state.games] == PLAYING
            owners[(next_state.games * size + next_state.units)[goes_on]] = next_state.players[goes_on]
            new_owners = owners[state.games[rows] * size + state.units[rows]]
            captures += int(((new_owners >= 0) & (new_owners != state.players[rows])).sum())
    return {f"Games against itself that end within {_SELF_PLAY_ROUNDS} rounds": get_share(ended, games),
            "In those games: captures from a rival, in each game": f"{captures / games:.0f}",
            "— friends next to each unit": f"{friends / units:.2f}",
            "— units without any friend next to them": f"{100 * lone_units / units:.0f}%",
            "— orders to hold, to attack, to defend": " / ".join(
                f"{100 * number / units:.0f}%" for number in (holds, attacks, defences))}


def measure_duel(model: ActorCritic, reference: ActorCritic, games: int, workers: int, options: dict) -> str:
    """How many times the model has more units than two copies of the other one. The seats rotate."""
    seats = np.arange(games) % 3

    def choose(state):
        actions = reference.act(state.observations)[0]
        is_tested = state.players == seats[state.games]
        if is_tested.any():
            actions[is_tested] = model.act(state.observations[is_tested])[0]
        return actions

    counts = np.zeros((games, 3))
    with GameBatch(games, workers, _SELF_PLAY_ROUNDS, {**options, "players": "External,External,External"}) as batch:
        for _, _, state, is_playing in play_first_games(batch, choose, _SELF_PLAY_ROUNDS):
            counts[is_playing] = state.unit_counts[is_playing]
    return get_share(int((counts.argmax(axis=1) == seats).sum()), games)


def examine(model: ActorCritic, reference: ActorCritic, options: dict, games: int, workers: int) -> dict:
    """The whole exam of one model. The reference is the prey of the hunts. Returns a dict: question → answer."""
    answers: dict = {}
    for opponent, rounds in (("Aggressive", 400), ("Hunter", 400), ("Passive", _START_ROUNDS)):
        strength = measure_strength(model, opponent, games, rounds, workers, options)
        answers.update({name: value for name, value in strength.items()
                        if opponent != "Passive" or not name.startswith("Victories")})
    for name, prey in (("the reference", reference), ("itself", model)):
        answers[f"Hunts: six units catch a lone one, which plays as {name}"] = measure_hunts(model, prey, games, options)
    answers.update(measure_habits(model, max(games // 4, workers), workers, options))
    return answers


def find_reference(module: str) -> str:
    """The file with the model of a module, or the one of the standard game if it has none."""
    files = [os.path.join(MODULES, name, "ppo_model.pt") for name in (module, "standard")]
    return next(filter(os.path.exists, files))


def main():
    parser = argparse.ArgumentParser(description="Examine a trained model")
    parser.add_argument("model", help="file of a model trained by train_ppo.py")
    parser.add_argument("options", nargs="*", metavar="option=value", help="options of the server, such as module=facing")
    parser.add_argument("--reference", help="model to compare it with. By default, the one of the module")
    parser.add_argument("--games", type=int, default=192, help="games for each question. The games against itself are four times fewer")
    parser.add_argument("--workers", type=int, default=4, help="processes that play the games")
    args = parser.parse_args()
    if not all("=" in option for option in args.options):
        parser.error("write each option of the server as name=value")
    options = {"seed": _SEED, **dict(option.split("=", 1) for option in args.options)}
    reference_file = args.reference or find_reference(options.get("module", "standard"))

    start = time.time()
    torch.set_num_threads(1)
    torch.manual_seed(1)
    reference = ActorCritic.load(reference_file)
    columns = {"Reference": examine(reference, reference, options, args.games, args.workers)}
    if not os.path.samefile(args.model, reference_file):
        model = ActorCritic.load(args.model)
        columns["This model"] = examine(model, reference, options, args.games, args.workers)
        question = "Alone against two references: it has the most units at the end (chance: 33%)"
        columns["Reference"][question] = "—"
        columns["This model"][question] = measure_duel(model, reference, max(args.games // 2, args.workers), args.workers, options)

    print(f"| | {' | '.join(columns)} |\n|---|{'---|' * len(columns)}")
    for question in columns["Reference"]:
        print(f"| {question} | {' | '.join(answers[question] for answers in columns.values())} |")
    print(f"\n{args.games} games for each question, in {time.time() - start:.0f} seconds. Between brackets: where the true value is, 95 times "
          "out of 100. It is about these two models only: another training with the same settings can end differently.")


if __name__ == "__main__":
    main()
