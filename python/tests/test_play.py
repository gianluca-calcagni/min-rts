"""Tests for minrts.play and minrts.connection: they join the games of a real server."""

import threading
import time

from minrts.connection import Seat
from minrts.play import RandomPolicy, play_game

from .conftest import NOBODY_MOVES


def test_play_a_whole_game(start_server):
    address = start_server("players=External,Hunter", "length=3", "seed=1")
    results = []
    thread = threading.Thread(target=lambda: results.append(play_game(address, None, "Test", RandomPolicy())), daemon=True)
    thread.start()
    thread.join(timeout=30)
    assert results and results[0]["result"] in ("Victory", "Defeat")


def test_edit_the_rules_during_a_game(start_server, write_module):
    options = write_module("still", NOBODY_MOVES)
    seat = Seat(start_server("players=External,Marching", "length=5", "seed=1", "unknownHoles=false",
                             *(f"{name}={value}" for name, value in options.items())))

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
    write_module("still", "GameModule.define( oops")
    time.sleep(1)
    assert not go_somewhere(), "a mistake in the file changes nothing"
    write_module("still", NOBODY_MOVES.replace("new Rule(", "").replace("} )", "}"))
    time.sleep(1)
    assert not go_somewhere(), "rules that decide nothing are refused"
    write_module("still", 'GameModule.define( "still", function() { return { base: "standard" }; } );')
    time.sleep(1)
    assert go_somewhere()
    seat.close()
