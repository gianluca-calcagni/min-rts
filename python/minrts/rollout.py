"""
Experience for the training: what the units knew, what they did, and how good it was.

It is independent multi-agent learning with shared parameters (known as IPPO): each unit
is an agent with its own sequence of rounds. A part of the reward belongs to its whole team,
the rest to the units that have captured another one or that have been captured.
The advantages are estimated with GAE (Schulman, 2015) along the sequence of each unit,
so nothing leaks from one unit to another.
"""

from typing import Callable, NamedTuple

import numpy as np

from .game_batch import DEFEAT, OVER, PLAYING, STOPPED, VICTORY, BatchState, GameBatch

# The rewards are about 1 or less at each round, because a network learns badly from big numbers
TEAM_REWARD = 0.05    # for each unit gained by the team, compared with the average of its rivals
CAPTURE_REWARD = 0.5  # for each unit that captures another one. Whoever is captured pays the same
RESULT_REWARD = 5.0   # for whoever wins. Whoever loses pays the same


class Experience(NamedTuple):
    """One row for each action of each unit."""
    observations: np.ndarray
    actions: np.ndarray
    log_probs: np.ndarray
    advantages: np.ndarray
    returns: np.ndarray


def get_rewards(state: BatchState, actions: np.ndarray, next_state: BatchState, next_rows: np.ndarray) -> np.ndarray:
    """What each unit earned by going from a state to the next one (see get_next_rows)."""
    games, players = next_state.results.shape
    owners = state.games * players + state.players
    counts = np.bincount(owners, minlength=games * players).reshape(games, players)

    # The team: units gained compared with the rivals, and the final result
    gains = next_state.unit_counts.astype(float) - counts
    if players > 1:
        gains -= (gains.sum(axis=1, keepdims=True) - gains) / (players - 1)
    results = (next_state.results == VICTORY).astype(float) - (next_state.results == DEFEAT)
    rewards = (TEAM_REWARD * gains + RESULT_REWARD * results).reshape(-1)[owners]

    # The unit: it was captured if it has changed owner
    rewards[(next_rows < 0) & (next_state.outcomes[state.games] == PLAYING)] -= CAPTURE_REWARD

    # It captured another one if the enemy in front of it has become a friend. All those that
    # attacked together earn the same, but whoever was only turning towards the enemy has not
    # attacked. It works only if a unit can see the cells next to it
    rows = np.nonzero((next_rows >= 0) & (actions > 0))[0]
    rows = rows[next_state.turning[next_rows[rows]] == 0]
    cells = 7 * actions[rows]  # each cell has seven numbers: see "Observation space" in ARCHITECTURE.md
    was_enemy = state.observations[rows, cells + 2] == 1
    is_friend = next_state.observations[next_rows[rows], cells + 1] == 1
    rewards[rows[was_enemy & is_friend]] += CAPTURE_REWARD
    return rewards


def get_next_rows(state: BatchState, next_state: BatchState) -> np.ndarray:
    """Where each unit is in the next state. It is -1 if its sequence ends here, because the
    game has ended or because the unit has changed owner."""
    size = 1 + max(state.units.max(initial=0), next_state.units.max(initial=0))
    row_of_unit = np.full(len(state.outcomes) * int(size), -1)
    row_of_unit[next_state.games * int(size) + next_state.units] = np.arange(len(next_state.games))
    rows = row_of_unit[state.games * int(size) + state.units]
    is_same_owner = np.zeros(len(rows), dtype=bool)
    is_same_owner[rows >= 0] = next_state.players[rows[rows >= 0]] == state.players[rows >= 0]
    return np.where(is_same_owner & (next_state.outcomes[state.games] == PLAYING), rows, -1)


def get_advantages(rewards: list, values: list, next_rows: list, last_values: np.ndarray,
                   gamma: float, lam: float) -> list:
    """Generalised advantage estimation. Each list has one array for each round, except
    for last_values: the values of the state after the last round."""
    advantages: list = [None] * len(rewards)
    # The last item of each array is for the rows equal to -1: nothing comes after the end
    next_values, next_advantages = np.append(last_values, 0.0), np.zeros(len(last_values) + 1)
    for t in range(len(rewards) - 1, -1, -1):
        delta = rewards[t] + gamma * next_values[next_rows[t]] - values[t]
        advantages[t] = delta + gamma * lam * next_advantages[next_rows[t]]
        next_values, next_advantages = np.append(values[t], 0.0), np.append(advantages[t], 0.0)
    return advantages


def collect(batch: GameBatch, act: Callable, rounds: int, gamma: float = 0.99, lam: float = 0.95) -> tuple:
    """Play some rounds of all the games, which go on from where they were.

    Args:
        act: function that receives the observations, and returns the actions, the logarithms
             of their probabilities, and the values (see ActorCritic.act)

    Returns the Experience, and some statistics about the games that have ended.
    """
    steps: list = []
    over = stopped = 0
    for _ in range(rounds):
        state = batch.state
        actions, log_probs, values = act(state.observations)
        next_state = batch.step(actions)
        next_rows = get_next_rows(state, next_state)
        rewards = get_rewards(state, actions, next_state, next_rows)
        # A game that is stopped has no end: what would have come next is worth about the same
        rewards += gamma * values * (next_state.outcomes[state.games] == STOPPED)
        steps.append((state.observations, actions, log_probs, values, rewards, next_rows))
        over += int((next_state.outcomes == OVER).sum())
        stopped += int((next_state.outcomes == STOPPED).sum())

    observations, actions, log_probs, values, rewards, next_rows = map(list, zip(*steps))
    last_values = act(batch.state.observations)[2]
    advantages = get_advantages(rewards, values, next_rows, last_values, gamma, lam)
    all_advantages, all_values = np.concatenate(advantages), np.concatenate(values)
    experience = Experience(np.concatenate(observations), np.concatenate(actions), np.concatenate(log_probs),
                            all_advantages.astype("f4"), (all_advantages + all_values).astype("f4"))
    return experience, {"decisions": len(all_values), "games_over": over, "games_stopped": stopped}
