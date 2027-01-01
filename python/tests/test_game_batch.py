"""Tests for minrts.game_batch: they play some games on the JS engine."""

import json

import numpy as np
import pytest

from minrts.game_batch import OVER, PLAYING, STOPPED, GameBatch, GameBatchError

from .conftest import NOBODY_MOVES

OPTIONS = {"players": "External,External", "length": 5, "seed": 3}


def _play_randomly(rounds, **arguments):
    rng = np.random.default_rng(1)
    with GameBatch(**arguments) as batch:
        states = [batch.state]
        for _ in range(rounds):
            states.append(batch.step(rng.integers(0, 7, len(batch.state.games))))
        return states


def test_state_of_many_games(node):
    states = _play_randomly(30, games=5, max_rounds=20, options=OPTIONS)
    assert states[0].games.tolist() == [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]
    assert states[0].players.tolist() == [0, 1] * 5
    for state, next_state in zip(states, states[1:]):
        assert state.observations.shape == (len(state.games), 140)
        assert state.observations.max() == 1
        assert (state.observations[:, 1] == 1).all(), "each unit sees itself"
        for game in np.nonzero(next_state.outcomes == PLAYING)[0]:
            for player in range(2):
                units = ((next_state.games == game) & (next_state.players == player)).sum()
                assert units == next_state.unit_counts[game, player]
    assert (states[20].outcomes != PLAYING).any()
    assert not (np.array([state.outcomes for state in states[1:20]]) == STOPPED).any()


def test_rewards_belong_to_the_units_that_have_acted(node):
    states = _play_randomly(30, games=5, workers=2, max_rounds=20, options=OPTIONS)
    assert len(states[0].rewards) == 0
    for state, next_state in zip(states, states[1:]):
        assert next_state.rewards.shape == state.games.shape
    assert any(next_state.rewards.any() for next_state in states)


def test_same_seed_same_games(node):
    first, second = (_play_randomly(15, games=4, workers=2, options=OPTIONS) for _ in range(2))
    for state, other_state in zip(first, second):
        assert all((a == b).all() for a, b in zip(state, other_state))


def test_workers_play_different_games(node):
    state = _play_randomly(1, games=4, workers=2, options=OPTIONS)[0]
    assert state.games.max() == 3
    state = _play_randomly(12, games=2, workers=2, options=OPTIONS)[-1]
    assert (state.observations[state.games == 0].sum(axis=0) != state.observations[state.games == 1].sum(axis=0)).any()


def test_computer_players(node):
    states = _play_randomly(60, games=3, max_rounds=60, options={**OPTIONS, "players": "External,Hunter"})
    assert states[0].results.shape == (3, 1)
    assert any((state.outcomes == OVER).any() for state in states)


def test_other_rules(node, write_module):
    options = write_module("still", NOBODY_MOVES)
    with GameBatch(1, options={**OPTIONS, **options}) as batch, GameBatch(1, options=OPTIONS) as normal_batch:
        assert batch.description["rules"] != normal_batch.description["rules"]
        assert batch.description["module"]["name"] == "still"
        for _ in range(10):
            state = batch.step(np.ones(len(batch.state.games)))
        assert state.unit_counts.tolist() == [[1, 1]]


def test_choose_a_reward(node):
    with GameBatch(1, options={**OPTIONS, "seed": "3", "reward": "necessary"}) as batch:
        assert batch.description["reward"] == "necessary"
    with pytest.raises(GameBatchError):
        GameBatch(1, options={**OPTIONS, "reward": "unknown"})


def test_recordings(node, tmp_path):
    _play_randomly(12, games=2, max_rounds=5, options={**OPTIONS, "record": "true", "recordings": tmp_path})
    recordings = [file.read_text().splitlines() for file in tmp_path.iterdir()]
    assert sorted(map(len, recordings)) == [3, 3, 6, 6, 6, 6]
    assert json.loads(recordings[0][0])["type"] == "header"


def test_mistakes(node):
    with pytest.raises(GameBatchError):
        GameBatch(1, options={"length": 99})
    with pytest.raises(GameBatchError):
        GameBatch(1, options={"players": "Human,External"})
    with GameBatch(1, options=OPTIONS) as batch:
        with pytest.raises(ValueError):
            batch.step([0])
        with pytest.raises(ValueError):
            batch.step([0, 7])
        assert len(batch.step([0, 0]).games) == 2


def test_positions(node, tmp_path):
    header = {"type": "header", "config": {"length": 5, "shape": "Hexagon", "degreesOfFreedom": "hexagonal"}, "holeCells": []}
    attack = [{"x": 0, "y": 0, "playerId": "p1"}, {"x": 1, "y": 0, "playerId": "p2"}]
    chase = [{"x": 0, "y": 0, "playerId": "p1"}, {"x": 3, "y": 0, "playerId": "p2"}, {"x": 0, "y": 3, "playerId": "p2"}]
    file = tmp_path / "positions.jsonl"
    file.write_text("\n".join(json.dumps({**header, "units": units}) for units in (attack, chase)))
    with GameBatch(2, options={**OPTIONS, "seed": 0, "positions": file}) as batch:
        assert batch.state.players.tolist() == [0, 1, 0, 1, 1]
        state = batch.step([2, 0, 0, 0, 0])  # the first unit attacks the one at its east
        assert state.outcomes.tolist() == [OVER, PLAYING]
        assert state.unit_counts.tolist() == [[2, 0], [1, 2]]
    file.write_text(json.dumps({**header, "units": attack[:1] * 2}))
    with pytest.raises(GameBatchError):
        GameBatch(1, options={**OPTIONS, "positions": file})
