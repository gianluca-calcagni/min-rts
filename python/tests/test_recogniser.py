"""Tests for minrts.recording, minrts.recogniser and minrts.train_recogniser."""

import json
import os

import numpy as np
import pytest

from minrts import REPOSITORY
from minrts.hex_map import HexMap
from minrts.recording import get_board, read_recording

torch = pytest.importorskip("torch")

from minrts.recogniser import (EMPTY, HOLE, HORIZONS, NEUTRAL, PLAYERS, Recogniser, analyse,  # noqa: E402
                               describe, find_peaks, get_report)
from minrts.train_recogniser import get_batch, get_examples, get_losses, join, play_games, train  # noqa: E402

REPLAY = os.path.join(REPOSITORY, "modules", "standard", "recordings", "snowball.jsonl")


@pytest.fixture(scope="module")
def recording():
    with open(REPLAY, encoding="utf-8") as file:
        return read_recording(file.read())


def _make_text(rounds, neutral=True):
    """A game on a small map: p1 at the centre goes east, and it captures p2 at the last round."""
    units = [{"id": "A", "x": 0, "y": 0, "playerId": "p1"}, {"id": "B", "x": 2, "y": 0, "playerId": "p2"}]
    if neutral:
        units.append({"id": "C", "x": -2, "y": 0, "playerId": "p3"})
    records = [{"type": "header", "config": {"length": 3, "shape": "Hexagon"}, "holeCells": [[0, 2]], "units": units,
                "players": [{"id": f"p{index}", "name": f"Player {index}"} for index in (1, 2, 3)]}]
    for number in range(1, rounds + 1):
        units = json.loads(json.dumps(units))
        units[0]["x"] = 1
        if number == rounds:
            units[1]["playerId"] = "p1"
        records.append({"type": "round", "n": number, "units": units, "intents": [
            {"unitId": "A", "direction": "east"}, {"unitId": "B", "direction": "north"}]})
    return "\n".join(map(json.dumps, records))


def test_hex_map():
    hex_map = HexMap(3, "Hexagon")
    assert len(hex_map.get_cells()) == 19
    neighbours = get_board(3).neighbours
    for cell, row in enumerate(neighbours):
        assert row[0] == cell and len(set(row)) == 7
        for step in range(6):
            assert neighbours[row[1 + step], 1 + (step + 3) % 6] == cell, "the opposite step comes back"


@pytest.mark.parametrize("length", [3, 6, 9])
def test_a_rotated_map_is_the_same_map(length):
    board = get_board(length)
    for step in range(6):
        assert (board.rotation[board.neighbours[:, 1 + step]]
                == board.neighbours[board.rotation, 1 + (step + 1) % 6]).all()


def test_read_recording(recording):
    small = read_recording(_make_text(3))
    board = get_board(3)
    assert small.cells[:, 0].tolist() == [board.index[0, 0]] + [board.index[1, 0]] * 3
    assert small.owners.tolist() == [[0, 1, 2]] * 3 + [[0, 0, 2]]
    assert small.steps.tolist() == [[0, 0, 0]] + [[2, 0, 0]] * 3
    assert small.holes.nonzero()[0].tolist() == [board.index[0, 2]]
    assert small.rounds.tolist() == [0, 1, 2, 3]
    assert not small.is_over and read_recording(_make_text(3, neutral=False)).is_over
    assert recording.is_over and recording.owners[-1, 0] == 1, "Player 2 wins this game"


def test_describe():
    contents, steps = describe(read_recording(_make_text(3)))
    board = get_board(3)
    assert contents[0, board.index[0, 0]] == 0 and contents[1, board.index[0, 0]] == EMPTY
    assert contents[1, board.index[1, 0]] == 0 and steps[1, board.index[1, 0]] == 2
    assert contents[3, board.index[2, 0]] == 0, "it was captured"
    assert contents[0, board.index[-2, 0]] == NEUTRAL and contents[0, board.index[0, 2]] == HOLE


def test_examples():
    rounds = HORIZONS[0] + 4
    enemy = get_board(3).index[2, 0]
    later = get_examples(read_recording(_make_text(rounds)), every=2)["later_owners"][:, enemy, 0]
    assert later.tolist() == [1, 1, 0, -1, -1, -1], "it is captured at the last round, then the game stops"
    examples = get_examples(read_recording(_make_text(rounds, neutral=False)), every=2)
    assert examples["later_owners"][:, enemy, 0].tolist() == [1, 1, 0, 0, 0, 0], "after a victory nothing changes"
    assert examples["share"][0].tolist() == [1, 0, 0]


def test_varied_batches_describe_the_same_game():
    """Whatever the rotation is, an attacker is still next to its target, and it still goes there."""
    data = join([get_examples(read_recording(_make_text(12, neutral=False)), every=2)])[3]
    neighbours = get_board(3).neighbours
    winners = set()
    for _ in range(40):
        batch = get_batch(data, torch.tensor([1]), 3, "cpu", is_varied=True)
        contents, steps, later = (batch[name][0].numpy() for name in ("contents", "steps", "later_owners"))
        attacker = int(steps.nonzero()[0][0])
        target = neighbours[attacker, steps[attacker]]
        assert contents[target] < PLAYERS and contents[target] != contents[attacker]
        assert (contents == HOLE).sum() == 1
        assert batch["share"][0].argmax() == contents[attacker]
        assert later[target, 0] == contents[target] and later[target, 1] == contents[attacker]
        winners.add(int(contents[attacker]))
    assert winners == {0, 1, 2}


def test_analyse(recording):
    analysis = analyse(Recogniser(), recording)
    states, units = recording.owners.shape
    assert analysis.gains.shape == analysis.advantage.shape == (states, len(HORIZONS), PLAYERS)
    assert analysis.risk.shape == analysis.surprise.shape == (states, len(HORIZONS), units)
    assert ((0 <= analysis.risk) & (analysis.risk <= 1)).all()
    assert not np.isnan(analysis.surprise).any(), "the game is over, so everything is known"
    assert np.allclose(analysis.winner.sum(axis=1), 1)
    report = get_report(recording, analysis, count=2)
    assert report.count("Round ") == 2 and report.count("Rounds ") == 2


def test_find_peaks():
    assert find_peaks(np.array([1, 5, 4, 0, np.nan, 3]), 3, 1) == [1, 5, 3]


def test_train(node, tmp_path):
    examples = play_games(os.path.join(REPOSITORY, "modules", "standard", "ppo_model.pt"), 3, 40, {"length": 5, "seed": 1}, str(tmp_path))
    assert len(examples) >= 3 and not list(tmp_path.iterdir()), "the recordings are erased"
    torch.manual_seed(1)
    model = Recogniser()
    batch = get_batch(join(examples)[5], torch.arange(20), 5, "cpu", is_varied=False)

    def get_loss():
        guess = model.board(batch["contents"], batch["steps"], torch.as_tensor(get_board(5).neighbours))
        return sum(get_losses(guess, batch).values()).item()

    before = get_loss()
    assert train(model, examples, "cpu", minutes=1, passes=30, batch_size=16) > 0
    assert get_loss() < 0.9 * before
