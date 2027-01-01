"""
Many games at the same time, played by the JS engine: the way to train a model.

The rules, the rewards, the observations and the computer players are all on the JS side, so they are
written only once. This module starts some copies of server_cli.js in its training mode,
and exchanges numbers with them (the format is in docs/ARCHITECTURE.md).

    options = {"players": "External,External,External", "length": 9, "seed": 1}
    with GameBatch(games=64, workers=4, max_rounds=200, options=options) as batch:
        state = batch.state                    # what each unit knows: see BatchState
        for _ in range(1000):
            actions = choose(state.observations)   # one action (0-6) for each unit
            state = batch.step(actions)

The options are the same as those of the server (see README.md). The External players are
controlled by this program, while the others are computer players.

It needs Node.js: either the command "node", or the one in the variable MINRTS_NODE.
"""

import json
import os
import subprocess
from typing import NamedTuple, Optional

import numpy as np

from . import REPOSITORY

# What happened to a game during the last round. After OVER or STOPPED, another game has started
PLAYING, OVER, STOPPED = 0, 1, 2

# What happened to a player during the last round (PLAYING, or one of these)
VICTORY, DEFEAT = 1, 2


class GameBatchError(Exception):
    """The JS side cannot go on."""


class BatchState(NamedTuple):
    """The outcome of the last round, and the units that are waiting for an action."""
    outcomes: np.ndarray      # [games]: PLAYING, OVER, or STOPPED
    results: np.ndarray       # [games, players]: PLAYING, VICTORY, or DEFEAT
    unit_counts: np.ndarray   # [games, players]: units owned at the end of the last round
    games: np.ndarray         # [units]: index of the game
    players: np.ndarray       # [units]: index of the owner, among the External players
    units: np.ndarray         # [units]: index of the unit, which never changes during a game
    observations: np.ndarray  # [units, observationSize]: what each unit knows (zeros and ones)
    rewards: np.ndarray       # [units of the previous state]: what each one has just earned. See "Rewards" in docs/MODULES.md


class _Worker:
    """One copy of server_cli.js."""

    def __init__(self, games: int, max_rounds: int, options: dict):
        script = os.path.join(REPOSITORY, "server_cli.js")
        settings = {**options, "training": games, "maxRounds": max_rounds}
        try:
            self._process = subprocess.Popen(
                [os.environ.get("MINRTS_NODE", "node"), script]
                + [f"{name}={value}" for name, value in settings.items()],
                stdin=subprocess.PIPE, stdout=subprocess.PIPE)
        except FileNotFoundError as error:
            raise GameBatchError("Node.js is needed: see README.md") from error
        description = self._process.stdout.readline()
        if not description:
            raise GameBatchError("The training mode of server_cli.js did not start: the reason is above")
        self.description = json.loads(description)
        self._actions_count = 0

    def _read(self, number_type: str, count: int) -> np.ndarray:
        numbers = np.dtype(number_type)
        content = self._process.stdout.read(count * numbers.itemsize)
        if len(content) < count * numbers.itemsize:
            raise GameBatchError("server_cli.js has stopped")
        return np.frombuffer(content, numbers)

    def receive(self) -> BatchState:
        games, players = self.description["gamesNumber"], self.description["playersNumber"]
        units = int(self._read("<u4", 1)[0])
        unit_counts = self._read("<u2", games * players).reshape(games, players)
        game_indexes = self._read("<u2", units)
        unit_indexes = self._read("<u2", units)
        player_indexes = self._read("u1", units)
        results = self._read("u1", games * players).reshape(games, players)
        outcomes = self._read("u1", games)
        size = self.description["observationSize"]
        observations = self._read("u1", units * size).reshape(units, size)
        rewards = self._read("<f4", self._actions_count)
        return BatchState(outcomes, results, unit_counts, game_indexes, player_indexes,
                          unit_indexes, observations, rewards)

    def send(self, actions: np.ndarray) -> None:
        self._actions_count = len(actions)
        try:
            self._process.stdin.write(actions.astype("u1").tobytes())
            self._process.stdin.flush()
        except BrokenPipeError as error:
            raise GameBatchError("server_cli.js has stopped") from error

    def close(self) -> None:
        """The worker stops by itself, as soon as there are no more actions to read.
        Until then, it may be still writing the last state."""
        self._process.stdout.close()
        try:
            self._process.stdin.close()
        except BrokenPipeError:
            pass
        self._process.wait()


class GameBatch:
    """Many games at the same time. As soon as one ends, another one takes its place."""

    # Each worker has its own seeds, far from those of the others
    _SEEDS_PER_WORKER = 1_000_000

    def __init__(self, games: int = 32, workers: int = 1, max_rounds: int = 200,
                 options: Optional[dict] = None):
        """Start the games.

        Args:
            games: number of games at the same time, shared among the workers
            workers: number of processes. Each one keeps a core of the computer busy
            max_rounds: number of rounds after which a game is stopped
            options: options of the server, such as {"length": 9, "module": "facing"}
        """
        if not 1 <= workers <= games:
            raise ValueError("There must be at least one game for each worker")
        options = dict(options or {})
        seed = int(options.get("seed", int.from_bytes(os.urandom(3), "little")))
        self._workers: list = []
        self._unit_counts: list = []
        try:
            for index in range(workers):
                games_of_worker = games // workers + (index < games % workers)
                self._workers.append(_Worker(games_of_worker, max_rounds, {
                    **options, "seed": seed + index * self._SEEDS_PER_WORKER}))
            self.description: dict = {**self._workers[0].description, "gamesNumber": games}
            self.state: BatchState = self._receive()
        except Exception:
            self.close()
            raise

    def _receive(self) -> BatchState:
        states = [worker.receive() for worker in self._workers]
        self._unit_counts = [len(state.games) for state in states]
        first_games = np.cumsum([0] + [len(state.outcomes) for state in states[:-1]])
        states = [state._replace(games=state.games.astype(np.int64) + first_game)
                  for state, first_game in zip(states, first_games)]
        return BatchState(*(np.concatenate(arrays) for arrays in zip(*states)))

    def step(self, actions) -> BatchState:
        """Play one round of each game, with one action for each unit of self.state:
        0 is to hold, 1-6 are the directions clockwise from north-east, as seen by the player."""
        actions = np.asarray(actions)
        if actions.shape != self.state.games.shape:
            raise ValueError("There must be one action for each unit")
        if len(actions) and not (0 <= actions.min() and actions.max() < self.description["actionsNumber"]):
            raise ValueError("Unknown action")
        for worker, part in zip(self._workers, np.split(actions, np.cumsum(self._unit_counts)[:-1])):
            worker.send(part)
        self.state = self._receive()
        return self.state

    def close(self) -> None:
        """Stop all the games."""
        for worker in self._workers:
            worker.close()
        self._workers = []

    def __enter__(self) -> "GameBatch":
        return self

    def __exit__(self, *_) -> None:
        self.close()
