"""
Reads the recorded games (see "Recording format" in docs/ARCHITECTURE.md) as arrays of numbers.
Any recording of a game is valid, whoever its players are.
"""

import json
from functools import lru_cache
from typing import NamedTuple

import numpy as np

from .hex_map import DIRECTIONS, STEPS, HexMap


class Board:
    """The cells of a hexagonal map as numbers, from 0 on."""

    def __init__(self, length: int):
        hex_map = HexMap(length, "Hexagon")
        self.cells = hex_map.get_cells()
        self.index = {cell: index for index, cell in enumerate(self.cells)}

        # [cells, 7]: each cell, followed by those next to it, clockwise from north-east
        self.neighbours = np.array([[self.index[hex_map.get_cell(x + dx, y + dy)]
                                     for dx, dy in [(0, 0)] + STEPS] for x, y in self.cells])

        # [cells]: where each cell goes when the map is rotated clockwise by 60 degrees
        self.rotation = np.array([self.index[x + y, -x] for x, y in self.cells])


get_board = lru_cache(maxsize=None)(Board)


class Recording(NamedTuple):
    """A recorded game. The state 0 is its start, the state N is the end of its N-th round."""
    length: int           # length of the map
    players: list         # names of the players, without the neutral one
    unit_ids: list        # emoticon of each unit
    holes: np.ndarray     # [cells]: true for the holes
    owners: np.ndarray    # [states, units]: index of the player. The neutral one is the last
    cells: np.ndarray     # [states, units]: index of the cell (see Board)
    steps: np.ndarray     # [states, units]: what the unit has just tried to do: 0 to hold, 1-6 to go in
                          # that direction, clockwise from north-east. A captured unit has the step of its attacker
    rounds: np.ndarray    # [states]: number of the round, as shown by replay.html

    @property
    def is_over(self) -> bool:
        """True if somebody has won."""
        return bool((self.owners[-1] == self.owners[-1][0]).all() and self.owners[-1][0] < len(self.players))


def read_recording(text: str) -> Recording:
    """Read the text of a file .jsonl."""
    header, *rounds = [json.loads(line) for line in text.splitlines() if line.strip()]
    config = header["config"]
    if config["shape"] != "Hexagon" or "holeCells" not in header:
        raise ValueError("Only the recordings on hexagonal maps are supported, with the list of the holes")
    board = get_board(config["length"])
    holes = np.zeros(len(board.cells), dtype=bool)
    holes[[board.index[tuple(cell)] for cell in header["holeCells"]]] = True

    unit_ids = [unit["id"] for unit in header["units"]]
    unit_index = {unit_id: index for index, unit_id in enumerate(unit_ids)}
    player_index = {player["id"]: index for index, player in enumerate(header["players"])}
    step_index = {direction: index + 1 for index, direction in enumerate(DIRECTIONS)}
    shape = (len(rounds) + 1, len(unit_ids))
    owners, cells, steps = (np.zeros(shape, dtype=number_type) for number_type in ("i1", "i2", "i1"))
    for state, record in enumerate([header] + rounds):
        for unit in record["units"]:
            index = unit_index[unit["id"]]
            owners[state, index] = player_index[unit["playerId"]]
            cells[state, index] = board.index[unit["x"], unit["y"]]
        for intent in record.get("intents", []):
            steps[state, unit_index[intent["unitId"]]] = step_index.get(intent["direction"], 0)
    first_round = rounds[0]["n"] - 1 if rounds else 0
    return Recording(config["length"], [player["name"] for player in header["players"][:-1]], unit_ids, holes,
                     owners, cells, steps, np.array([first_round] + [record["n"] for record in rounds]))
