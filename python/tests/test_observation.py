"""Tests for minrts.observation: what a unit knows must be the same on the two sides."""

import zlib

import pytest

from minrts.connection import Seat
from minrts.game_batch import GameBatch
from minrts.observation import Observer


# A sight that depends on what each unit has just done
_WATCHER = """GameModule.define( "NAME", function() { return { base: "BASE", getRules: function( baseRules ) { return [
    new Sight( "Watcher", ( unit, intent ) => !intent ? 2 : intent.action === Intent.Action.Hold ? 3 : 1 ),
    ...baseRules.filter( rule => rule instanceof Rule )
]; } }; } );"""


# Three steps ahead, so that the holes make the units see around them
_FAR_BLINKERS = """GameModule.define( "far-blinkers", function() { return { base: "facing", getRules: function( baseRules ) { return [
    new Sight( "Far ahead", () => 3, ( unit, cell ) => unit.canStep( cell ) ),
    ...baseRules.filter( rule => rule instanceof Rule )
]; } }; } );"""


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
    "length=5 module=watcher",
    "length=4 module=facing front=3 turn=1 mirroredViews=true",
    "length=4 module=facing-watcher front=1 dof=Four",
    "length=4 module=blinkers mirroredViews=true",
    "length=5 module=blinkers shape=Rhombus front=3 depth=2 dof=Five mirroredViews=true",
    "length=5 module=far-blinkers front=3 dof=Four",
    "length=5 module=energy",
    "length=5 module=energy cap=true",
])
def test_same_observations_as_the_training(start_server, write_module, line):
    for name, base in [("watcher", "standard"), ("facing-watcher", "facing")]:
        write_module(name, _WATCHER.replace("NAME", name).replace("BASE", base))
    modules = write_module("far-blinkers", _FAR_BLINKERS)["modules"]
    options = {**dict(option.split("=") for option in line.split()), "modules": modules,
               "players": "External,External", "seed": 11}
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
                observations = [observer.observe(unit) for unit in units]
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
