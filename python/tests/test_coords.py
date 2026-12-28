"""Tests for minrts.coords — ported from the tests of the coordinates and of the maps in tests.js."""

from minrts.coords import (
    Sextant, get_sextant, rotate_by_multiple_sextants,
    MapShape, MapDegreesOfFreedom,
    is_hole, is_valid_canonical_position, get_canonical_coords,
    global_to_local, local_to_global, rotate_direction,
)


# ============================================================
# COMPASS TESTS
# ============================================================

class TestGetSextant:
    def test_all_6_sextants_plus_center(self):
        assert get_sextant(0, 0) is None
        assert get_sextant(-1, 2) == Sextant.North
        assert get_sextant(1, 1) == Sextant.NorthEast
        assert get_sextant(2, -1) == Sextant.SouthEast
        assert get_sextant(1, -2) == Sextant.South
        assert get_sextant(-1, -1) == Sextant.SouthWest
        assert get_sextant(-2, 1) == Sextant.NorthWest

    def test_boundary_cases(self):
        assert get_sextant(0, 3) == Sextant.North
        assert get_sextant(3, 0) == Sextant.NorthEast
        assert get_sextant(0, -3) == Sextant.South
        assert get_sextant(-3, 0) == Sextant.SouthWest


class TestRotation:
    def test_all_6_rotations(self):
        x, y = 2, 1
        assert rotate_by_multiple_sextants(x, y, 0) == (2, 1)
        assert rotate_by_multiple_sextants(x, y, 1) == (3, -2)
        assert rotate_by_multiple_sextants(x, y, 2) == (1, -3)
        assert rotate_by_multiple_sextants(x, y, 3) == (-2, -1)
        assert rotate_by_multiple_sextants(x, y, 4) == (-3, 2)
        assert rotate_by_multiple_sextants(x, y, 5) == (-1, 3)
        assert rotate_by_multiple_sextants(x, y, 6) == (2, 1)

    def test_negative_turns(self):
        x, y = 2, 1
        assert rotate_by_multiple_sextants(x, y, -1) == (-1, 3)
        assert rotate_by_multiple_sextants(x, y, -3) == (-2, -1)

    def test_round_trip_identity(self):
        x, y = 3, -1
        for _ in range(6):
            x, y = (x + y, -x)  # one CW rotation
        assert (x, y) == (3, -1)


# ============================================================
# MAP MATH TESTS
# ============================================================

class TestCanonicalCoords:
    def test_hexagon_center_unchanged(self):
        assert get_canonical_coords(0, 0, 3, MapShape.Hexagon) == (0, 0)

    def test_hexagon_interior_unchanged(self):
        assert get_canonical_coords(1, 1, 3, MapShape.Hexagon) == (1, 1)

    def test_hexagon_north_wrap_valid(self):
        cx, cy = get_canonical_coords(0, 3, 3, MapShape.Hexagon)
        assert is_valid_canonical_position(cx, cy, 3, MapShape.Hexagon)

    def test_hexagon_south_wrap_valid(self):
        cx, cy = get_canonical_coords(0, -3, 3, MapShape.Hexagon)
        assert is_valid_canonical_position(cx, cy, 3, MapShape.Hexagon)

    def test_hexagon_ne_wrap_valid(self):
        cx, cy = get_canonical_coords(3, 0, 3, MapShape.Hexagon)
        assert is_valid_canonical_position(cx, cy, 3, MapShape.Hexagon)

    def test_valid_positions_include_the_edges(self):
        for shape in (MapShape.Hexagon, MapShape.Rhombus):
            for x in range(-5, 6):
                for y in range(-5, 6):
                    is_canonical = get_canonical_coords(x, y, 4, shape) == (x, y)
                    assert is_valid_canonical_position(x, y, 4, shape) == is_canonical

    def test_hexagon_idempotent(self):
        cx, cy = get_canonical_coords(1, 2, 4, MapShape.Hexagon)
        assert get_canonical_coords(cx, cy, 4, MapShape.Hexagon) == (cx, cy)

    def test_rhombus_wrapping(self):
        length = 4
        diameter = 2 * length - 1
        assert get_canonical_coords(0, 0, length, MapShape.Rhombus) == (0, 0)
        w1 = get_canonical_coords(4, 0, length, MapShape.Rhombus)
        w2 = get_canonical_coords(4 - diameter, 0, length, MapShape.Rhombus)
        assert w1 == w2


class TestIsHole:
    def test_six_dof_no_holes(self):
        assert is_hole(0, 0, MapDegreesOfFreedom.Six) is False
        assert is_hole(1, 1, MapDegreesOfFreedom.Six) is False
        assert is_hole(3, 5, MapDegreesOfFreedom.Six) is False

    def test_four_dof_has_holes(self):
        assert is_hole(0, 0, MapDegreesOfFreedom.Four) is True
        assert is_hole(1, 0, MapDegreesOfFreedom.Four) is False
        assert is_hole(2, 0, MapDegreesOfFreedom.Four) is True
        assert is_hole(1, 1, MapDegreesOfFreedom.Four) is False
        assert is_hole(2, 2, MapDegreesOfFreedom.Four) is True


# ============================================================
# COORDINATE TRANSLATION TESTS
# ============================================================

class TestCoordinateTranslation:
    def test_round_trip_identity_no_rotation(self):
        length, shape = 5, MapShape.Hexagon
        ox, oy, rot = 2, 0, 0
        for px, py in [(0,0), (1,1), (-2,3), (3,-1), (-1,-1)]:
            lx, ly = global_to_local(px, py, ox, oy, rot, length, shape)
            bx, by = local_to_global(lx, ly, ox, oy, rot, length, shape)
            assert (bx, by) == get_canonical_coords(px, py, length, shape)

    def test_round_trip_with_rotation(self):
        length, shape = 5, MapShape.Hexagon
        ox, oy, rot = 2, 0, 2
        for px, py in [(0,0), (2,0), (-1,2), (3,-2)]:
            lx, ly = global_to_local(px, py, ox, oy, rot, length, shape)
            bx, by = local_to_global(lx, ly, ox, oy, rot, length, shape)
            assert (bx, by) == get_canonical_coords(px, py, length, shape)

    def test_origin_maps_to_zero(self):
        assert global_to_local(2, 0, 2, 0, 3, 5, MapShape.Hexagon) == (0, 0)

    def test_two_players_see_different_coords(self):
        length, shape = 5, MapShape.Hexagon
        l0 = global_to_local(1, 1, 2, 0, 0, length, shape)
        l1 = global_to_local(1, 1, -2, 2, 2, length, shape)
        assert l0 != l1

    def test_toroidal_wrapping(self):
        length, shape = 3, MapShape.Hexagon
        lx, ly = global_to_local(-2, 2, 2, 0, 0, length, shape)
        dist = max(abs(lx), abs(ly), abs(lx + ly))
        assert dist <= length - 1

    def test_round_trip_rhombus(self):
        length, shape = 4, MapShape.Rhombus
        ox, oy, rot = 1, 1, 3
        for px, py in [(0,0), (2,1), (-1,-1), (1,1)]:
            lx, ly = global_to_local(px, py, ox, oy, rot, length, shape)
            bx, by = local_to_global(lx, ly, ox, oy, rot, length, shape)
            assert (bx, by) == get_canonical_coords(px, py, length, shape)


class TestRotateDirection:
    def test_basic_rotations(self):
        assert rotate_direction("north-east", 0) == "north-east"
        assert rotate_direction("north-east", 1) == "east"
        assert rotate_direction("north-east", 2) == "south-east"
        assert rotate_direction("north-east", 3) == "south-west"
        assert rotate_direction("east", -1) == "north-east"
        assert rotate_direction("north", 2) == "north"  # hold unchanged

    def test_full_cycle(self):
        d = "east"
        for _ in range(6):
            d = rotate_direction(d, 1)
        assert d == "east"
