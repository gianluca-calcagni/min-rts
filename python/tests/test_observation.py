"""Tests for minrts.observation: what a unit knows must be the same on the two sides."""

import zlib

import pytest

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
])
def test_same_observations_as_the_training(start_server, line):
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
