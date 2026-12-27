"""
NDJSON recording writer for MIN-RTS.
Produces .jsonl files compatible with replay.html.

Format (from ARCHITECTURE.md Section 2):
  Line 1: header (type, config, players, units)
  Lines 2+: round records (type, n, units, intents)
All coordinates are global.
"""

import json
import uuid
from typing import TextIO

from .engine import Game, Round, Intent, IntentOutcome


def write_header(game: Game, f: TextIO):
    """Write the NDJSON header line."""
    header = {
        "type": "header",
        "config": {
            "length": game.map.length,
            "shape": game.map.shape.value,
            "degreesOfFreedom": game.map.degrees_of_freedom.value,
        },
        "players": [],
        "units": [],
    }

    for player in game.players:
        if player is game.resource_player:
            header["players"].append({
                "id": player.id,
                "name": player.name,
                "type": "Passive",
                "originX": 0,
                "originY": 0,
                "rotation": 0,
            })
        else:
            header["players"].append({
                "id": player.id,
                "name": player.name,
                "type": "Human",  # RL agents recorded as Human for replay
                "originX": player.origin_x,
                "originY": player.origin_y,
                "rotation": player.rotation,
            })

    for unit in game.units.values():
        header["units"].append({
            "id": unit.id,
            "x": unit.current_cell.x,
            "y": unit.current_cell.y,
            "playerId": unit.current_player.id,
        })

    # Hole cells in global (canonical) coordinates. Mirror of the JS
    # serverSideController.buildHeaderRecord behaviour: the live game derives
    # holes client-side from `is_hole(x, y, dof)`, but that formula only covers
    # DoF holes and misses pattern-specific extras (e.g. Kaleido's randomly-
    # placed symmetric hole orbit). Shipping the full hole set here lets
    # replay.html render them without knowing the pattern's internals.
    header["holeCells"] = [
        [cell.x, cell.y]
        for cell in game.map.cells.values()
        if cell.is_hole
    ]

    f.write(json.dumps(header) + "\n")


def write_round(game: Game, round_obj: Round, f: TextIO):
    """Write a round record line after round resolution.
    Matches JS buildRoundRecord(): uses game.round_counter (post-increment)
    and reads each unit's previous_intent (not the round's intents dict),
    which correctly captures inherited intents for converted units."""
    record = {
        "type": "round",
        "n": game.round_counter,
        "units": [],
        "intents": [],
    }

    for unit in game.units.values():
        record["units"].append({
            "id": unit.id,
            "x": unit.current_cell.x,
            "y": unit.current_cell.y,
            "playerId": unit.current_player.id,
        })

    for unit in game.units.values():
        prev = unit.previous_intent
        if prev is None:
            continue
        record["intents"].append({
            "unitId": unit.id,
            "action": prev.action.value,
            "fromX": prev.current_cell.x,
            "fromY": prev.current_cell.y,
            "toX": prev.step.next_cell.x,
            "toY": prev.step.next_cell.y,
            "direction": prev.step.direction.value,
            "outcome": prev.outcome.value,
        })

    f.write(json.dumps(record) + "\n")


class GameRecorder:
    """Records a complete game to NDJSON lines in memory."""

    def __init__(self):
        self.lines: list[str] = []

    def record_header(self, game: Game):
        """Call once before the first round."""
        import io
        buf = io.StringIO()
        write_header(game, buf)
        self.lines.append(buf.getvalue().rstrip("\n"))

    def record_round(self, game: Game, round_obj: Round):
        """Call after each play_next_round()."""
        import io
        buf = io.StringIO()
        write_round(game, round_obj, buf)
        self.lines.append(buf.getvalue().rstrip("\n"))

    def save(self, path: str):
        """Write all lines to a .jsonl file."""
        with open(path, "w") as f:
            for line in self.lines:
                f.write(line + "\n")

    def to_string(self) -> str:
        return "\n".join(self.lines) + "\n"
