"""
Training of a recogniser (see recogniser.py): a model of the players plays many games against
itself on different maps, then the recogniser learns to guess what comes next.

Usage (from the folder python/):
    python -m minrts.train_recogniser ../modules/standard/ppo_model.pt --name my-recogniser

The folder of the results contains the recogniser and its metrics. The metrics compare the
two networks on games never seen during the training, map by map. The unit is the nat: the
lower, the better.
"""

import argparse
import glob
import json
import os
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import torch
import torch.nn.functional as F

from .game_batch import GameBatch
from .modules import get_training_folder
from .policy import ActorCritic
from .recogniser import HORIZONS, PLAYERS, Guess, Recogniser, describe
from .recording import Recording, get_board, read_recording

MAPS = [{"length": 9}, {"length": 9, "carvings": 3}, {"length": 9, "carvings": 6}, {"length": 9, "dof": "Five"},
        {"length": 7}, {"length": 7, "carvings": 3}, {"length": 6, "carvings": 2}]
NEW_MAPS = [{"length": 8, "carvings": 4}, {"length": 10, "carvings": 2}]  # never used by the training


def play_games(player: str, games: int, max_rounds: int, options: dict, folder: str) -> list:
    """Let a model play against itself. Returns the examples of each game (see get_examples)."""
    model = ActorCritic.load(player)
    results = []
    with tempfile.TemporaryDirectory(dir=folder) as recordings:  # they are large: about 7 KB for each round
        with GameBatch(games, 1, max_rounds, {"players": ",".join(["External"] * PLAYERS), "record": "true",
                                              "recordings": recordings, **options}) as batch:
            ended = np.zeros(games, dtype=int)
            while not ended.all():
                ended += batch.step(model.act(batch.state.observations)[0]).outcomes != 0
        for file_name in sorted(glob.glob(os.path.join(recordings, "*.jsonl"))):
            with open(file_name, encoding="utf-8") as file:
                recording = read_recording(file.read())
            if recording.is_over or len(recording.owners) > max_rounds:  # the others were interrupted by the end of the batch
                results.append(get_examples(recording))
    return results


def get_examples(recording: Recording, every: int = 4) -> dict:
    """Some states of a game, and what happened later."""
    last = len(recording.owners) - 1
    states = np.arange(0, last, every)
    contents, steps = describe(recording, states)
    later_owners = np.full((*contents.shape, len(HORIZONS)), -1, dtype="i1")  # -1 means unknown, or no unit
    rows = np.arange(len(states))[:, None]
    for index, horizon in enumerate(HORIZONS):
        is_known = (states + horizon <= last) | recording.is_over  # after a victory nothing changes
        owners = recording.owners[np.minimum(states + horizon, last)]
        later_owners[rows, recording.cells[states], index] = np.where(is_known[:, None], owners, -1)
    counts = np.bincount(recording.owners[-1], minlength=PLAYERS + 1)[:PLAYERS]
    share = np.repeat((counts / counts.sum())[None].astype("f4"), len(states), axis=0)
    return {"length": recording.length, "contents": contents, "steps": steps, "later_owners": later_owners,
            "share": share}


def join(examples: list) -> dict:
    """Put together the examples of many games. Returns a dict: length of the map → tensors."""
    names = ["contents", "steps", "later_owners", "share"]
    return {length: {name: torch.as_tensor(np.concatenate([game[name] for game in examples if game["length"] == length]))
                     for name in names} for length in sorted({game["length"] for game in examples})}


def get_batch(tensors: dict, rows: torch.Tensor, length: int, device: str, is_varied: bool) -> dict:
    """Some examples, ready for the networks. Since nobody is special, neither a player nor a
    direction, the players are shuffled and the map is rotated."""
    batch = {name: tensor[rows].to(device).long() if name != "share" else tensor[rows].to(device)
             for name, tensor in tensors.items()}
    if is_varied:
        rotation = torch.arange(len(get_board(length).cells))
        turns = int(torch.randint(6, ()))
        for _ in range(turns):
            rotation = torch.as_tensor(get_board(length).rotation)[rotation]
        origin = torch.argsort(rotation).to(device)  # where the content of each cell comes from
        for name in ("contents", "steps", "later_owners"):
            batch[name] = batch[name][:, origin]
        batch["steps"] = torch.where(batch["steps"] > 0, (batch["steps"] - 1 + turns) % 6 + 1, 0)

        order = torch.randperm(PLAYERS)  # the new index of each player
        new_index = torch.cat([order, torch.arange(PLAYERS, 7)]).to(device)
        batch["contents"] = new_index[batch["contents"]]
        batch["later_owners"] = torch.where(batch["later_owners"] >= 0, new_index[batch["later_owners"].clamp(min=0)], -1)
        batch["share"] = batch["share"][:, torch.argsort(order).to(device)]
    return batch


def get_losses(guess: Guess, batch: dict) -> dict:
    """How wrong a network is about each thing that it guesses."""
    losses = {}
    for index, horizon in enumerate(HORIZONS):
        losses[f"owners_{horizon}"] = F.cross_entropy(
            guess.owners[:, :, index].flatten(0, 1), batch["later_owners"][:, :, index].flatten(), ignore_index=-1)
    losses["winner"] = F.cross_entropy(guess.winner, batch["share"].argmax(dim=-1))
    losses["share"] = F.cross_entropy(guess.share, batch["share"])
    return losses


@torch.no_grad()
def evaluate(model: Recogniser, examples: list, device: str) -> dict:
    """The average losses of both networks, and how often they guess the winner."""
    totals: dict = {}
    for length, tensors in join(examples).items():
        neighbours = torch.as_tensor(get_board(length).neighbours).to(device)
        for rows in torch.arange(len(tensors["share"])).split(256):
            batch = get_batch(tensors, rows, length, device, is_varied=False)
            for name, network in (("board", model.board), ("counting", model.counting)):
                guess = network(batch["contents"], batch["steps"], neighbours)
                numbers = {key: value.item() for key, value in get_losses(guess, batch).items()}
                is_right = guess.winner.argmax(dim=-1) == batch["share"].argmax(dim=-1)
                numbers["winner_guessed"] = is_right.float().mean().item()
                for key, value in numbers.items():
                    if value == value:  # there is no owner to guess in the very last rounds
                        total = totals.setdefault(f"{name}_{key}", [0.0, 0])
                        total[0] += value * len(rows)
                        total[1] += len(rows)
    return {name: round(total / count, 4) for name, (total, count) in totals.items()}


def train(model: Recogniser, examples: list, device: str, minutes: float, passes: int,
          batch_size: int = 128, learning_rate: float = 2e-3) -> int:
    """Improve a recogniser until it has seen all the examples a few times, or until the time
    is over. Returns the number of steps."""
    data = join(examples)
    optimizer = torch.optim.AdamW(model.parameters(), lr=learning_rate, weight_decay=1e-2)
    neighbours = {length: torch.as_tensor(get_board(length).neighbours).to(device) for length in data}
    start, steps = time.time(), 0
    for index in range(passes):
        batches = [(length, rows) for length, tensors in data.items()
                   for rows in torch.randperm(len(tensors["share"])).split(batch_size)]
        for position, number in enumerate(torch.randperm(len(batches)).tolist()):
            # Whichever ends first decides the pace: the steps get smaller and smaller, down to zero
            progress = max((index + position / len(batches)) / passes, (time.time() - start) / (60 * minutes))
            if progress >= 1:
                return steps
            optimizer.param_groups[0]["lr"] = learning_rate * min(1.0, (steps + 1) / 100) * (1 - progress)
            length, rows = batches[number]
            batch = get_batch(data[length], rows, length, device, is_varied=True)
            loss = sum(sum(get_losses(network(batch["contents"], batch["steps"], neighbours[length]), batch).values())
                       for network in (model.board, model.counting))
            optimizer.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            steps += 1
        print(f"pass={index + 1} seconds={time.time() - start:.0f} loss={loss.item():.3f}", flush=True)
    return steps


def main():
    parser = argparse.ArgumentParser(description="Train a recogniser of the interesting moments of a game")
    parser.add_argument("player", help="file of the model that plays the games, trained by train_ppo.py")
    parser.add_argument("--name", required=True, help="name of this training: its folder is modules/standard/trainings/<name>/")
    parser.add_argument("--games", type=int, default=80, help="games for each kind of map")
    parser.add_argument("--max-rounds", type=int, default=300, help="rounds after which a game is stopped")
    parser.add_argument("--workers", type=int, default=2, help="kinds of maps to play at the same time")
    parser.add_argument("--passes", type=int, default=8, help="times that each example is seen")
    parser.add_argument("--minutes", type=float, default=10, help="longest time for the learning, without the games")
    parser.add_argument("--seed", type=int, default=1)
    args = parser.parse_args()
    output = get_training_folder("standard", args.name)
    model_file = os.path.join(output, "recogniser.pt")
    if os.path.exists(model_file):
        raise SystemExit(f"There is already a recogniser in {output}. Choose another name")
    os.makedirs(output, exist_ok=True)
    torch.set_num_threads(1)
    torch.manual_seed(args.seed)
    device = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"

    # Play the games. One game out of eight is for the evaluation only
    start = time.time()
    with ThreadPoolExecutor(args.workers) as executor:
        def play(index_and_options):
            index, options = index_and_options
            games = args.games if options in MAPS else args.games // 4
            return play_games(args.player, games, args.max_rounds,
                              {"seed": args.seed + 1_000_000 * index, **options}, output)
        games_by_map = list(executor.map(play, enumerate(MAPS + NEW_MAPS)))
    training = [game for games in games_by_map[:len(MAPS)] for game in games[len(games) // 8:]]
    print(f"games={sum(map(len, games_by_map))} examples={sum(len(game['share']) for game in training)} "
          f"seconds={time.time() - start:.0f} device={device}", flush=True)

    model = Recogniser().to(device)
    steps = train(model, training, device, args.minutes, args.passes)
    torch.save({name: tensor.cpu() for name, tensor in model.state_dict().items()}, model_file)
    metrics = {"steps": steps, "examples": sum(len(game["share"]) for game in training), "maps": []}
    for options, games in zip(MAPS + NEW_MAPS, games_by_map):
        is_new = options in NEW_MAPS
        held_out = games if is_new else games[:len(games) // 8]
        metrics["maps"].append({"options": options, "is_new": is_new, "games": len(held_out),
                                **evaluate(model, held_out, device)})
        print(json.dumps(metrics["maps"][-1]), flush=True)
    with open(os.path.join(output, "metrics.json"), "w", encoding="utf-8") as file:
        json.dump(metrics, file, indent=2)
    print(f"The results are in {output} ({time.time() - start:.0f} seconds)")


if __name__ == "__main__":
    main()
