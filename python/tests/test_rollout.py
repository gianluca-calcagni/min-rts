"""Tests for minrts.rollout. No game is played, except in the last test."""

import numpy as np

from minrts.game_batch import DEFEAT, OVER, PLAYING, VICTORY, BatchState, GameBatch
from minrts.rollout import (CAPTURE_REWARD, RESULT_REWARD, TEAM_REWARD, collect, get_advantages,
                            get_next_rows, get_rewards)


def _create_state(outcomes, results, unit_counts, units):
    """The units are a list of (game, player, unit)."""
    games, players, indexes = np.array(units).T
    return BatchState(np.array(outcomes), np.array(results), np.array(unit_counts), games, players, indexes,
                      np.zeros(len(units), dtype="u1"), np.zeros((len(units), 140), dtype="u1"))


# Two games with two players. The first game goes on, and the unit 5 captures the unit 7.
# In the second game, the player 1 loses its only unit
_STATE = _create_state([PLAYING, PLAYING], [[0, 0], [0, 0]], [[1, 2], [1, 1]],
                       [(0, 0, 5), (0, 1, 6), (0, 1, 7), (1, 0, 5), (1, 1, 6)])
_NEXT_STATE = _create_state([PLAYING, OVER], [[0, 0], [VICTORY, DEFEAT]], [[2, 1], [2, 0]],
                            [(0, 0, 5), (0, 0, 7), (0, 1, 6), (1, 0, 5), (1, 1, 6)])
_ACTIONS = np.array([3, 3, 0, 3, 0])
_STATE.observations[0, 7 * 3 + 2] = 1       # the unit 5 sees an enemy in the direction 3...
_NEXT_STATE.observations[0, 7 * 3 + 1] = 1  # ... which has become a friend


def test_rewards_of_the_team_and_of_the_units():
    rewards = get_rewards(_STATE, _ACTIONS, _NEXT_STATE, get_next_rows(_STATE, _NEXT_STATE))
    team, result = 2 * TEAM_REWARD, RESULT_REWARD
    np.testing.assert_allclose(rewards, [team + CAPTURE_REWARD, -team, -team - CAPTURE_REWARD, team + result, -team - result])


def test_no_reward_for_turning_towards_a_captured_unit():
    # Another unit has captured the enemy, while the unit 5 was only turning towards it
    turning = np.array([1, 0, 0, 0, 0])
    rewards = get_rewards(_STATE, _ACTIONS, _NEXT_STATE._replace(turning=turning), get_next_rows(_STATE, _NEXT_STATE))
    np.testing.assert_allclose(rewards[0], 2 * TEAM_REWARD)


def test_sequence_of_each_unit():
    # The captured unit starts another sequence, and nothing continues after the end of a game
    assert get_next_rows(_STATE, _NEXT_STATE).tolist() == [0, 2, -1, -1, -1]


def test_advantages_do_not_leak_between_units():
    # Two units and three rounds. The second unit is lost after the first round
    rewards = [np.array([1.0, 10.0]), np.array([2.0]), np.array([4.0])]
    values = [np.array([0.5, 0.25]), np.array([0.5]), np.array([0.5])]
    next_rows = [np.array([0, -1]), np.array([0]), np.array([0])]
    advantages = get_advantages(rewards, values, next_rows, np.array([8.0]), gamma=0.5, lam=0.5)
    third = 4 + 0.5 * 8 - 0.5
    second = 2 + 0.5 * 0.5 - 0.5 + 0.25 * third
    first = 1 + 0.5 * 0.5 - 0.5 + 0.25 * second
    np.testing.assert_allclose(advantages[0], [first, 10 - 0.25])
    np.testing.assert_allclose(advantages[1], [second])
    np.testing.assert_allclose(advantages[2], [third])


def test_collect_some_experience(node):
    rng = np.random.default_rng(1)

    def act(observations):
        size = len(observations)
        return rng.integers(0, 7, size), np.zeros(size), np.zeros(size)

    options = {"players": "External,External", "length": 4, "seed": 1}
    with GameBatch(3, max_rounds=10, options=options) as batch:
        experience, statistics = collect(batch, act, rounds=20)
    assert len({len(array) for array in experience}) == 1
    assert statistics["decisions"] == len(experience.actions)
    assert statistics["games_over"] + statistics["games_stopped"] >= 3
    assert np.isfinite(experience.advantages).all()
