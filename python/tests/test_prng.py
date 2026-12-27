"""Tests for minrts.prng. The same values are in tests.js: the two engines must always agree."""

import pytest
from minrts.engine import Game
from minrts.prng import SeededRandom


@pytest.mark.parametrize("seed, numbers", [
    (0, [3809008728, 1133695204, 53579671, 2891528803, 139681546, 2203266335]),
    (42, [2837322924, 544945897, 479756282, 3500138142, 339756180, 113173290]),
    (2147483647, [4273413024, 512412270, 2725035094, 3323596758, 4045068010, 1250192254]),
])
def test_same_numbers_as_the_reference_code(seed, numbers):
    """Calculated with the C code of the authors of xoshiro128**."""
    rng = SeededRandom(seed)
    assert [rng.next() * 4294967296 for _ in numbers] == numbers


def test_same_map_as_the_js_engine():
    game = Game(num_players=3, map_length=9, pattern="Kaleido", seed=42)
    hole_ids = sorted(cell.id for cell in game.map.cells.values() if cell.is_hole)
    unit_cell_ids = sorted(unit.current_cell.id for unit in game.units.values())
    assert " ".join(hole_ids) == "-2,-4 -2,6 -4,-2 -4,6 -6,2 -6,4 2,-6 2,4 4,-6 4,2 6,-2 6,-4"
    assert " ".join(unit_cell_ids) == "-1,-3 -1,0 -1,1 -1,4 -2,0 -2,2 -3,-1 -3,4 -4,1 -4,3 -4,4 -8,0 -8,8 0,-1 0,-2 0,-4 0,-8 0,0 0,1 0,2 0,8 1,-1 1,-4 1,0 1,3 2,-2 2,0 3,-4 3,1 4,-1 4,-3 4,0 8,-8 8,0"
