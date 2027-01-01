"""Tests for minrts.exam. They need PyTorch, but they do not train any model."""

import json

import numpy as np
import pytest

torch = pytest.importorskip("torch")

from minrts.exam import examine, find_reference, get_share, measure_duel, measure_hunts, write_hunts
from minrts.policy import ActorCritic


class _Statue:
    """A player that always holds."""

    def act(self, observations):
        zeros = np.zeros(len(observations), dtype=int)
        return zeros, zeros, zeros


class _Attacker:
    """A player that attacks whoever is next to it. Otherwise it goes to its east."""

    def act(self, observations):
        enemies = observations[:, [7 * heading + 2 for heading in range(1, 7)]]
        actions = np.where(enemies.any(axis=1), 1 + enemies.argmax(axis=1), 2)
        return actions, actions, actions


def test_share_with_its_margin():
    assert get_share(50, 100) == "50% (40–60%)"
    assert get_share(0, 60).startswith("0% (0–")
    assert get_share(60, 60).endswith("–100%)")


def test_positions_of_the_hunts(tmp_path):
    write_hunts(str(tmp_path / "hunts.jsonl"), 5)
    hunts = [json.loads(line)["units"] for line in (tmp_path / "hunts.jsonl").read_text().splitlines()]
    assert len(hunts) == 5
    for prey, *hunters in hunts:
        assert prey == {"x": 0, "y": 0, "playerId": "p2"}
        assert len({(unit["x"], unit["y"]) for unit in hunters}) == 6


def test_hunts(node):
    options = {"module": "standard"}
    assert measure_hunts(_Statue(), _Statue(), 10, options).startswith("0%")
    caught = int(measure_hunts(_Attacker(), _Statue(), 10, options).split("%")[0])
    assert caught > 0, "a prey that never moves is caught by whoever passes by"


def test_duel_follows_the_seat_of_the_model(node):
    # With neutral units everywhere, whoever moves has more units than whoever never does
    options = {"length": 4, "seed": 1, "pattern": "Uniform"}
    assert measure_duel(_Attacker(), _Statue(), 9, 1, options).startswith("100%")
    assert measure_duel(_Statue(), _Attacker(), 9, 1, options).startswith("0%")


@pytest.mark.parametrize("module", ["standard", "facing"])
def test_whole_exam(node, module):
    torch.manual_seed(1)
    model = ActorCritic.load(find_reference(module))
    answers = examine(model, model, {"module": module, "length": 4, "seed": 1}, 4, 2)
    assert len(answers) == 12 and all(answers.values())
