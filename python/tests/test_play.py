"""Tests for minrts.play and minrts.connection: they join the games of a real server."""

import os
import shutil
import threading
import time

from minrts import REPOSITORY
from minrts.connection import Seat
from minrts.play import RandomPolicy, play_game

DEFAULT_RULES = os.path.join(REPOSITORY, "src", "server", "rules.js")
NOBODY_MOVES = """const gameRules = [ new Sight( "Two steps", () => 2 ), new Rule( "Nobody moves", function( round ) {
    for ( let id in round.intents ) round.intents[ id ].deniedBy( Intent.DenyReason.MovementBlock );
} ) ];"""


def test_play_a_whole_game(start_server):
    address = start_server("players=External,Hunter", "length=3", "seed=1")
    results = []
    thread = threading.Thread(target=lambda: results.append(play_game(address, None, "Test", RandomPolicy())), daemon=True)
    thread.start()
    thread.join(timeout=30)
    assert results and results[0]["result"] in ("Victory", "Defeat")


def test_edit_the_rules_during_a_game(start_server, tmp_path):
    rules = tmp_path / "rules.js"
    rules.write_text(NOBODY_MOVES)
    seat = Seat(start_server("players=External,Marching", "length=5", "seed=1", "unknownHoles=false", f"rules={rules}"))

    def go_somewhere() -> bool:
        """Try all the directions. Returns true if the unit has moved."""
        for step_x, step_y in [(0, 1), (1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1)]:
            unit = next(unit for unit in seat.state["visibleUnits"] if unit["isFriendly"])
            seat.submit([{"unitId": unit["unitId"], "commandType": "Move",
                          "targetX": unit["x"] + step_x, "targetY": unit["y"] + step_y}])
            if any(event["eventType"] == "Moved" for event in seat.wait_round()["events"]):
                return True
        return False

    assert not go_somewhere()
    rules.write_text("const gameRules = [ oops")
    time.sleep(1)
    assert not go_somewhere(), "a mistake in the file changes nothing"
    rules.write_text("const gameRules = [];")
    time.sleep(1)
    assert not go_somewhere(), "rules that decide nothing are refused"
    shutil.copyfile(DEFAULT_RULES, rules)
    time.sleep(1)
    assert go_somewhere()
    seat.close()
