"""Tests for minrts.observation: what a unit knows must be the same on the two sides."""

import os
import zlib

import pytest

from minrts import REPOSITORY
from minrts.connection import Seat
from minrts.game_batch import GameBatch
from minrts.observation import Observer


def _choose(observations) -> list:
    """The actions depend on the observations only, so the two games below are the same."""
    return [zlib.crc32(bytes(observation)) % 7 for observation in observations]


@pytest.mark.parametrize("line", [
    "length=5",
    "length=4 dof=Four mirroredViews=true",
    "length=3 unknownHoles=false",
    "length=4 shape=Rhombus dof=Five mirroredViews=true",
    "length=3 shape=Square",
    "length=4 cheats=NoFogOfWar",
    "length=5 rules=watcher.js",
    "length=4 front=3 turn=1 mirroredViews=true",
    "length=4 front=1 dof=Four rules=watcher.js",
])
def test_same_observations_as_the_training(start_server, tmp_path, line):
    # A sight that depends on what each unit has just done
    with open(os.path.join(REPOSITORY, "src", "server", "rules.js"), encoding="utf-8") as file:
        rules = file.read()
    assert "return 2;" in rules
    rules_path = tmp_path / "watcher.js"
    rules_path.write_text(rules.replace("return 2;", "return !intent ? 2 : intent.action === Intent.Action.Hold ? 3 : 1;")
                          .replace('"Two steps", function()', '"Watcher", function( unit, intent )'), encoding="utf-8")
    line = line.replace("watcher.js", str(rules_path))
    options = {**dict(option.split("=") for option in line.split()), "players": "External,External", "seed": 11}
    address = start_server(*(f"{name}={value}" for name, value in options.items()))
    first_seat = Seat(address)
    seats = [first_seat, Seat(address, game_id=first_seat.game_id)]
    observers = [Observer(seat.game_init) for seat in seats]
    compared = 0
    with GameBatch(1, options=options) as batch:
        for _ in range(40):
            if any(seat.game_over for seat in seats):
                break
            for player, (seat, observer) in enumerate(zip(seats, observers)):
                units = [unit for unit in seat.state["visibleUnits"] if unit["isFriendly"]]
                # Without the option "front", the training does not send the directions
                size = batch.description["observationSize"]
                observations = [observer.observe(unit)[:size] for unit in units]
                expected = batch.state.observations[batch.state.players == player].tolist()
                assert sorted(observations) == sorted(expected)
                compared += len(units)
                seat.submit([observer.get_command(unit, action) for unit, action in zip(units, _choose(observations))])
            for seat, observer in zip(seats, observers):
                observer.update(seat.wait_round())
            batch.step(_choose(batch.state.observations))
    for seat in seats:
        seat.close()
    assert compared > 30
