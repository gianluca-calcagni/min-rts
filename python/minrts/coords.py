"""
Coordinate math for MIN-RTS hex grid with toroidal topology.
Ported from utils.js — Compass, canonical coordinates, coordinate translation.
"""

from enum import Enum


# ============================================================
# ENUMS
# ============================================================

class Sextant(Enum):
    North = "North"
    NorthEast = "NorthEast"
    SouthEast = "SouthEast"
    South = "South"
    SouthWest = "SouthWest"
    NorthWest = "NorthWest"


ORDERED_SEXTANTS = [
    Sextant.North, Sextant.NorthEast, Sextant.SouthEast,
    Sextant.South, Sextant.SouthWest, Sextant.NorthWest,
]


class MapShape(Enum):
    Hexagon = "Hexagon"
    Rhombus = "Rhombus"


class MapDegreesOfFreedom(Enum):
    Three = "triangular"
    Four = "tetragonal"
    Five = "pentagonal"
    Six = "hexagonal"


# Direction values matching Step.Direction / orderedDirValues in JS
ORDERED_DIR_VALUES = [
    "north-east", "east", "south-east", "south-west", "west", "north-west"
]


# ============================================================
# COMPASS FUNCTIONS
# ============================================================

def get_sextant(x: int, y: int):
    """Get the sextant for the given axial coordinates relative to origin.
    Returns None at center (0,0)."""
    if x <= 0 and y > 0 and x + y > 0:
        return Sextant.North
    elif x > 0 and y >= 0:
        return Sextant.NorthEast
    elif x > 0 and y < 0 and x + y >= 0:
        return Sextant.SouthEast
    elif x >= 0 and y < 0 and x + y < 0:
        return Sextant.South
    elif x < 0 and y <= 0:
        return Sextant.SouthWest
    elif x < 0 and y > 0 and x + y <= 0:
        return Sextant.NorthWest
    else:
        return None


def get_turns_number(from_sextant: Sextant, to_sextant: Sextant) -> int:
    """Number of clockwise turns from one sextant to another (0–5)."""
    from_idx = ORDERED_SEXTANTS.index(from_sextant)
    to_idx = ORDERED_SEXTANTS.index(to_sextant)
    diff = to_idx - from_idx
    return diff if diff >= 0 else diff + 6


def rotate_by_multiple_sextants(x: int, y: int, turns: int):
    """Rotate axial coordinates by N sextants clockwise. Returns (rx, ry)."""
    t = turns % 6
    if t == 1 or t == -5:
        return (x + y, -x)
    elif t == 2 or t == -4:
        return (y, -x - y)
    elif t == 3 or t == -3:
        return (-x, -y)
    elif t == 4 or t == -2:
        return (-x - y, x)
    elif t == 5 or t == -1:
        return (-y, x + y)
    else:  # 0
        return (x, y)


# ============================================================
# MAP MATH
# ============================================================

def math_mod(x: int, y: int, z: int = 0) -> int:
    """Calculate result = x mod(y) + z where z <= result < z+y."""
    remainder = (x - z) % y
    return remainder + z


def is_hole(x: int, y: int, dof: MapDegreesOfFreedom) -> bool:
    """Returns True if coordinates lie on a hole for the given degrees of freedom."""
    if dof == MapDegreesOfFreedom.Three:
        mx = math_mod(x, 3)
        my = math_mod(y, 3)
        return (mx == 0 and my == 0) or (mx == 1 and my == 1) or (mx == 2 and my == 2)
    elif dof == MapDegreesOfFreedom.Four:
        return math_mod(x, 2) == 0 and math_mod(y, 2) == 0
    elif dof == MapDegreesOfFreedom.Five:
        mx = math_mod(x, 7)
        my = math_mod(y, 7)
        return ((mx, my) in {(0,0),(1,4),(2,1),(3,5),(4,2),(5,6),(6,3)})
    else:  # Six
        return False


def is_valid_canonical_position(x: int, y: int, length: int, shape: MapShape) -> bool:
    """Returns True if coordinates are within the canonical region."""
    if shape == MapShape.Hexagon:
        return (x > -length and x < length and
                y > -length and y < length and
                x + y > -length and x + y < length)
    else:  # Rhombus
        return (x > -(length - 1) and x < length - 1 and
                y > -(length - 1) and y < length - 1)


def get_canonical_coords(x: int, y: int, length: int, shape: MapShape):
    """Get canonical (wrapped) coordinates for a toroidal map. Returns (cx, cy)."""
    diameter = 2 * length - 1
    if shape == MapShape.Hexagon:
        if not is_valid_canonical_position(x, y, length, shape):
            sext = get_sextant(x, y)
            if sext == Sextant.North:
                x, y = x + length - 1, y - diameter
            elif sext == Sextant.NorthEast:
                x, y = x - length, y - length + 1
            elif sext == Sextant.SouthEast:
                x, y = x - diameter, y + length
            elif sext == Sextant.South:
                x, y = x - length + 1, y + diameter
            elif sext == Sextant.SouthWest:
                x, y = x + length, y + length - 1
            elif sext == Sextant.NorthWest:
                x, y = x + diameter, y - length
            # Recurse (may need multiple wraps)
            return get_canonical_coords(x, y, length, shape)
        return (x, y)
    else:  # Rhombus
        x = math_mod(x, diameter, -(length - 1))
        y = math_mod(y, diameter, -(length - 1))
        return (x, y)


# ============================================================
# COORDINATE TRANSLATION (per-player local coordinates)
# ============================================================

def global_to_local(x, y, origin_x, origin_y, rotation, length, shape):
    """Convert global coordinates to a player's local coordinate frame."""
    dx = x - origin_x
    dy = y - origin_y
    wx, wy = get_canonical_coords(dx, dy, length, shape)
    return rotate_by_multiple_sextants(wx, wy, -rotation)


def local_to_global(x, y, origin_x, origin_y, rotation, length, shape):
    """Convert local coordinates back to global."""
    rx, ry = rotate_by_multiple_sextants(x, y, rotation)
    gx = rx + origin_x
    gy = ry + origin_y
    return get_canonical_coords(gx, gy, length, shape)


def rotate_direction(direction: str, sextants: int) -> str:
    """Rotate a direction string by N sextants clockwise."""
    if direction not in ORDERED_DIR_VALUES:
        return direction  # "north" (hold) — leave unchanged
    idx = ORDERED_DIR_VALUES.index(direction)
    new_idx = (idx + sextants) % 6
    return ORDERED_DIR_VALUES[new_idx]


# ============================================================
# DIHEDRAL (D6) SYMMETRY — shared by Snowflake and Kaleido
# ============================================================

def get_snowflake_symmetry_coords(x: int, y: int):
    """Returns the orbit of the point (x, y) under the dihedral group D6:
    6 rotations (identity + five 60° rotations) AND
    6 reflections (the rotations composed with the x<->y reflection, called "twins").

    Coordinates are pre-canonical; callers that need on-map cells must pass
    each pair through HexMap.get_cell() to canonicalise and resolve the Cell.

    Used by Game.Pattern.Snowflake (to place a symmetric set of neutrals) and
    Game.Pattern.Kaleido (to place a symmetric set of holes). Keeping the
    logic in one place guarantees the two patterns share exactly the same
    symmetry and stay aligned with the JS side (utils.js).
    """
    return [
        (x, y), (-y, x + y), (-x - y, x),
        (-x, -y), (y, -x - y), (x + y, -x),
        (y, x), (-x, x + y), (-x - y, y),
        (-y, -x), (x, -x - y), (x + y, -y),
    ]
