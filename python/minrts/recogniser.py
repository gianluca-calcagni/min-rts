"""
Recognises the interesting moments of a recorded game.

A network looks at the whole board and guesses what comes next: who will own each unit some
rounds later, who will win, and the final share of the units. A second one makes the same
guesses, but it only counts the units. When the first network is more optimistic about a
player than the second one, that player has a good position: it may be a tactic.

Neither of them can play: they see everything, while the players do not.

Usage (from the folder python/):
    python -m minrts.recogniser ../modules/standard/recogniser.pt ../modules/standard/recordings/snowball.jsonl
"""

import argparse
from typing import NamedTuple

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

from .recording import Recording, get_board, read_recording

PLAYERS = 3           # the games with fewer players have some players without units
NEUTRAL = PLAYERS     # what is in a cell: the index of a player, or one of these
EMPTY, HOLE = PLAYERS + 1, PLAYERS + 2
CONTENTS = PLAYERS + 3
HORIZONS = (8, 32)    # how many rounds later the owners of the units are guessed
STEPS_NUMBER = 7      # what a unit has just tried to do: see Recording.steps


class Guess(NamedTuple):
    """Logits, for each state of a game."""
    owners: torch.Tensor  # [states, cells, horizons, players + 1]: owner of the unit that is now in that cell
    winner: torch.Tensor  # [states, players]
    share: torch.Tensor   # [states, players]: share of the units at the end


class BoardNetwork(nn.Module):
    """It sees the whole board. Each layer mixes a cell with those next to it."""

    def __init__(self, channels: int = 48, layers: int = 6):
        super().__init__()
        self.input = nn.Linear(CONTENTS + STEPS_NUMBER, channels)
        self.layers = nn.ModuleList(nn.Linear(7 * channels, channels) for _ in range(layers))
        self.norms = nn.ModuleList(nn.LayerNorm(channels) for _ in range(layers))
        self.owners = nn.Linear(2 * channels, len(HORIZONS) * (PLAYERS + 1))
        self.result = nn.Sequential(nn.Linear(channels, channels), nn.ReLU(), nn.Linear(channels, 2 * PLAYERS))

    def forward(self, contents: torch.Tensor, steps: torch.Tensor, neighbours: torch.Tensor) -> Guess:
        x = self.input(torch.cat([F.one_hot(contents, CONTENTS), F.one_hot(steps, STEPS_NUMBER)], -1).float())
        for layer, norm in zip(self.layers, self.norms):
            x = x + F.relu(layer(norm(x)[:, neighbours].flatten(-2)))
        summary = x.mean(dim=1)
        owners = self.owners(torch.cat([x, summary.unsqueeze(1).expand_as(x)], -1))
        winner, share = self.result(summary).chunk(2, -1)
        return Guess(owners.unflatten(-1, (len(HORIZONS), PLAYERS + 1)), winner, share)


class CountingNetwork(nn.Module):
    """It knows only how many units each player has, and how big the map is."""

    def __init__(self, hidden_size: int = 64):
        super().__init__()
        self.owners = nn.Sequential(nn.Linear(2 * CONTENTS + 1, hidden_size), nn.ReLU(),
                                    nn.Linear(hidden_size, len(HORIZONS) * (PLAYERS + 1)))
        self.result = nn.Sequential(nn.Linear(CONTENTS + 1, hidden_size), nn.ReLU(),
                                    nn.Linear(hidden_size, 2 * PLAYERS))

    def forward(self, contents: torch.Tensor, steps: torch.Tensor, neighbours: torch.Tensor) -> Guess:
        cells = F.one_hot(contents, CONTENTS).float()
        counts = torch.cat([10 * cells.mean(dim=1), torch.full_like(cells[:, 0, :1], contents.shape[1] / 200)], -1)
        owners = self.owners(torch.cat([cells, counts.unsqueeze(1).expand(-1, cells.shape[1], -1)], -1))
        winner, share = self.result(counts).chunk(2, -1)
        return Guess(owners.unflatten(-1, (len(HORIZONS), PLAYERS + 1)), winner, share)


class Recogniser(nn.Module):
    """The two networks together."""

    def __init__(self):
        super().__init__()
        self.board, self.counting = BoardNetwork(), CountingNetwork()

    @classmethod
    def load(cls, model_file: str) -> "Recogniser":
        model = cls()
        model.load_state_dict(torch.load(model_file, map_location="cpu", weights_only=True))
        return model


def describe(recording: Recording, states=None) -> tuple:
    """What the networks see at some states of a game (all of them by default): what is in
    each cell, and what the unit in that cell has just tried to do."""
    if len(recording.players) > PLAYERS:
        raise ValueError(f"There can be {PLAYERS} players at most")
    states = np.arange(len(recording.owners)) if states is None else np.asarray(states)
    rows, cells = states.shape[0], recording.holes.shape[0]
    contents = np.where(recording.holes, HOLE, EMPTY).astype("u1")[None].repeat(rows, axis=0)
    steps = np.zeros((rows, cells), dtype="u1")
    owners = recording.owners[states]
    row, places = np.arange(rows)[:, None], recording.cells[states]
    contents[row, places] = np.where(owners == len(recording.players), NEUTRAL, owners)
    steps[row, places] = recording.steps[states]
    return contents, steps


class Analysis(NamedTuple):
    """The opinion of a recogniser about a game."""
    gains: np.ndarray      # [states, horizons, players]: units that each player is expected to gain
    advantage: np.ndarray  # [states, horizons, players]: the same, compared with the network that only counts
    risk: np.ndarray       # [states, horizons, units]: probability that the owner of each unit changes
    surprise: np.ndarray   # [states, horizons, units]: how unexpected the owner some rounds later is, in nats.
                           # It is zero on average if the network is right, and unknown (nan) near the end
    winner: np.ndarray     # [states, players]: probability of winning


@torch.no_grad()
def analyse(model: Recogniser, recording: Recording) -> Analysis:
    """Ask a recogniser about all the states of a game."""
    contents, steps = (torch.as_tensor(numbers).long() for numbers in describe(recording))
    neighbours = torch.as_tensor(get_board(recording.length).neighbours)
    states, units = recording.owners.shape
    rows, places = np.arange(states)[:, None], recording.cells.astype(int)
    owners = np.where(recording.owners == len(recording.players), NEUTRAL, recording.owners).astype(int)

    def guess(network):
        parts = [network(contents[i:i + 256], steps[i:i + 256], neighbours) for i in range(0, states, 256)]
        logits = torch.cat([part.owners for part in parts])[rows, places]  # [states, units, horizons, owners]
        return logits.log_softmax(-1).numpy(), torch.cat([part.winner for part in parts]).softmax(-1).numpy()

    log_probs, winner = guess(model.board)
    counting_log_probs, _ = guess(model.counting)
    probs = np.exp(log_probs)
    counts = np.stack([(owners == player).sum(axis=1) for player in range(PLAYERS)], -1)
    expected = probs.sum(axis=1)[..., :PLAYERS]
    risk = 1 - np.take_along_axis(probs, owners[:, :, None, None], -1)[..., 0]
    surprise = np.full((states, units, len(HORIZONS)), np.nan)
    for index, horizon in enumerate(HORIZONS):
        last = states if recording.is_over else states - horizon  # after a victory nothing changes
        if last <= 0:
            continue
        later = owners[np.minimum(np.arange(last) + horizon, states - 1)]
        expectation = (probs[:last, :, index] * log_probs[:last, :, index]).sum(-1)
        actual = np.take_along_axis(log_probs[:last, :, index], later[..., None], -1)[..., 0]
        surprise[:last, :, index] = expectation - actual
    return Analysis(expected - counts[:, None], expected - np.exp(counting_log_probs).sum(axis=1)[..., :PLAYERS],
                    risk.transpose(0, 2, 1), surprise.transpose(0, 2, 1), winner)


def find_peaks(values: np.ndarray, count: int, distance: int) -> list:
    """The indexes of the highest values, far enough from each other."""
    values = np.where(np.isnan(values), -np.inf, values)
    peaks: list = []
    while len(peaks) < count and np.isfinite(values).any():
        peaks.append(int(values.argmax()))
        values[max(0, peaks[-1] - distance):peaks[-1] + distance + 1] = -np.inf
    return peaks


def get_report(recording: Recording, analysis: Analysis, count: int = 5) -> str:
    """The moments that are worth watching in replay.html."""
    horizon = 0  # the closest one is the easiest to watch
    rounds = HORIZONS[horizon]

    def name_units(values):
        return " ".join(recording.unit_ids[unit] for unit in np.argsort(-values)[:3])

    lines = [f"Good positions: units that a player should have in {rounds} rounds, beyond what the numbers suggest"]
    advantage = analysis.advantage[:-1, horizon]  # nothing comes after the last state
    for state in find_peaks(advantage.max(axis=-1), count, 2 * rounds):
        player = int(advantage[state].argmax())
        lines.append(f"  Round {recording.rounds[state]}: {recording.players[player]}, "
                     f"{advantage[state, player]:+.1f} units. In danger: {name_units(analysis.risk[state, horizon])}")
    lines.append(f"Surprises: what nobody could expect {rounds} rounds earlier")
    surprise = analysis.surprise[:-1, horizon]
    for state in find_peaks(surprise.sum(axis=-1), count, 2 * rounds):
        lines.append(f"  Rounds {recording.rounds[state]}-{recording.rounds[state] + rounds}: "
                     f"{name_units(surprise[state])}")
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description="Find the interesting moments of a recorded game")
    parser.add_argument("model", help="file of a recogniser trained by train_recogniser.py")
    parser.add_argument("recording", help="file .jsonl of the game")
    parser.add_argument("--count", type=int, default=5, help="number of moments of each kind")
    args = parser.parse_args()
    with open(args.recording, encoding="utf-8") as file:
        recording = read_recording(file.read())
    print(get_report(recording, analyse(Recogniser.load(args.model), recording), args.count))


if __name__ == "__main__":
    main()
