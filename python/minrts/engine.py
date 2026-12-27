"""
MIN-RTS game engine — minimal Python port for RL training.
Ported from domain.js (Cell, Map, Unit, Intent, Step, Round, Game).
"""

import random
from enum import Enum
from typing import Optional

from .coords import (
    MapShape, MapDegreesOfFreedom, Sextant,
    get_sextant, get_turns_number, rotate_by_multiple_sextants,
    is_hole, is_valid_canonical_position, get_canonical_coords,
    global_to_local, rotate_direction, get_snowflake_symmetry_coords,
)
from .prng import SeededRandom


# ============================================================
# CELL
# ============================================================

class Cell:
    __slots__ = ('parent_map', 'id', 'x', 'y', 'is_hole', '_adjacent_cells', 'current_unit')

    def __init__(self, parent_map, cell_id: str, x: int, y: int):
        self.parent_map = parent_map
        self.id = cell_id
        self.x = x
        self.y = y
        self.is_hole = is_hole(x, y, parent_map.degrees_of_freedom)
        self._adjacent_cells = None
        self.current_unit = None

    def distance_from(self, other) -> int:
        """Hex distance on the toroidal map."""
        dx, dy = self.parent_map.get_canonical_coords(other.x - self.x, other.y - self.y)
        if self.parent_map.shape == MapShape.Hexagon:
            return max(abs(dx), abs(dy), abs(dx + dy))
        else:
            # Rhombus — simplified (only hexagon needed for training)
            return max(abs(dx), abs(dy), abs(dx + dy))

    def get_sextant_of(self, other) -> Optional[Sextant]:
        dx, dy = self.parent_map.get_canonical_coords(other.x - self.x, other.y - self.y)
        return get_sextant(dx, dy)

    def get_adjacent_cells(self):
        """Returns ordered list of 6 adjacent cells (clockwise from North)."""
        if self._adjacent_cells is None:
            self._adjacent_cells = self._get_cells_with_distance(1)
        return self._adjacent_cells

    def _get_cells_with_distance(self, distance: int):
        """Get all cells at a given hex distance, clockwise from North."""
        cells = []
        x, y = self.x, self.y
        get = self.parent_map.get_cell

        # North sextant
        for dx in range(-distance + 1, 1):
            cells.append(get(x + dx, y + distance))
        # NorthEast sextant
        for dx in range(1, distance + 1):
            cells.append(get(x + dx, y + distance - dx))
        # SouthEast sextant
        for dy in range(-1, -distance - 1, -1):
            cells.append(get(x + distance, y + dy))
        # South sextant
        for dx in range(distance - 1, -1, -1):
            cells.append(get(x + dx, y - distance))
        # SouthWest sextant
        for dx in range(-1, -distance - 1, -1):
            cells.append(get(x + dx, y - distance - dx))
        # NorthWest sextant
        for dy in range(1, distance + 1):
            cells.append(get(x - distance, y + dy))

        return cells

    def set_current_unit(self, unit):
        self.current_unit = unit

    def remove_current_unit(self):
        self.current_unit = None


# ============================================================
# MAP
# ============================================================

class HexMap:
    """Toroidal hex grid map."""

    def __init__(self, length: int = 5, shape: MapShape = MapShape.Hexagon,
                 degrees_of_freedom: MapDegreesOfFreedom = MapDegreesOfFreedom.Six):
        self.length = length
        self.shape = shape
        self.degrees_of_freedom = degrees_of_freedom

        if shape == MapShape.Hexagon:
            self.diameter = 2 * length - 1
            self.total_cells = 3 * length * length - 3 * length + 1
        else:
            self.diameter = 2 * length - 1
            self.total_cells = self.diameter * self.diameter

        # Default unit count
        if degrees_of_freedom == MapDegreesOfFreedom.Three:
            duc = self.total_cells * 2 / 3
        elif degrees_of_freedom == MapDegreesOfFreedom.Four:
            duc = self.total_cells * 3 / 4
        elif degrees_of_freedom == MapDegreesOfFreedom.Five:
            duc = self.total_cells * 6 / 7
        else:
            duc = self.total_cells
        self.default_unit_count = (int(duc) // 14) * 2 + 1

        # Build cells
        self.cells: dict[str, Cell] = {}
        for y in range(-length, length + 1):
            for x in range(-length, length + 1):
                self.get_cell(x, y)

        # No player can start the game from a hole
        for cell in self.get_starting_cells():
            cell.is_hole = False

    def get_canonical_coords(self, x: int, y: int):
        return get_canonical_coords(x, y, self.length, self.shape)

    def get_cell(self, x: int, y: int) -> Cell:
        cx, cy = self.get_canonical_coords(x, y)
        cell_id = f"{cx},{cy}"
        if cell_id not in self.cells:
            self.cells[cell_id] = Cell(self, cell_id, cx, cy)
        return self.cells[cell_id]

    def is_valid_canonical_position(self, x: int, y: int) -> bool:
        return is_valid_canonical_position(x, y, self.length, self.shape)

    def get_random_empty_cell(self, rng: random.Random) -> Cell:
        non_hole_cells = [c for c in self.cells.values() if not c.is_hole and not c.current_unit]
        return rng.choice(non_hole_cells)

    def get_starting_cells(self):
        if self.shape == MapShape.Hexagon:
            max_dist = self.length - 1
            sx = (max_dist + 1) // 2
            sy = 0
            return [
                self.get_cell(sx, sy),
                self.get_cell(-(sx + sy), sx),
                self.get_cell(sy, -(sx + sy)),
            ]
        else:
            max_dist = self.length - 1 + (self.length + 1) // 3
            sx = (max_dist + 3) // 4
            sy = max_dist // 4
            return [
                self.get_cell(sx, sy),
                self.get_cell(-sx, -sy),
            ]

    def get_starting_rotations(self):
        if self.shape == MapShape.Hexagon:
            return [0, 2, 4]
        else:
            return [0, 3]

    def get_snowflake_symmetry_cells(self, x: int, y: int):
        """Return the D6 orbit of (x, y) as Cell objects (canonicalised, de-duplicated)."""
        by_id = {}
        out = []
        for (sx, sy) in get_snowflake_symmetry_coords(x, y):
            cell = self.get_cell(sx, sy)
            if cell.id not in by_id:
                by_id[cell.id] = True
                out.append(cell)
        return out

    def are_non_hole_cells_connected(self) -> bool:
        """BFS over non-hole cells; True iff they form a single connected component."""
        # Seed + count in one pass
        seed = None
        total_non_hole = 0
        for cell in self.cells.values():
            if not cell.is_hole:
                total_non_hole += 1
                if seed is None:
                    seed = cell
        if seed is None:
            return True  # vacuously connected
        visited = {seed.id}
        queue = [seed]
        head = 0
        reached = 1
        while head < len(queue):
            cell = queue[head]
            head += 1
            # _get_cells_with_distance returns all 6 neighbours regardless of hole status; filter here
            for n in cell._get_cells_with_distance(1):
                if not n.is_hole and n.id not in visited:
                    visited.add(n.id)
                    queue.append(n)
                    reached += 1
        return reached == total_non_hole


# ============================================================
# STEP
# ============================================================

class StepDirection(Enum):
    North = "north"           # Hold
    NorthEast = "north-east"
    East = "east"
    SouthEast = "south-east"
    South = "south"           # Fallback
    SouthWest = "south-west"
    West = "west"
    NorthWest = "north-west"


class Step:
    __slots__ = ('unit', 'player', 'current_cell', 'next_cell', 'direction',
                 'increment_x', 'increment_y')

    def __init__(self, unit, next_cell: Cell):
        self.unit = unit
        self.player = unit.current_player
        self.current_cell = unit.current_cell
        self.next_cell = next_cell
        self.increment_x = 0
        self.increment_y = 0
        self.direction = StepDirection.North
        self._set_direction()

    def _set_direction(self):
        sext = self.current_cell.get_sextant_of(self.next_cell)
        if sext == Sextant.North:
            self.increment_x, self.increment_y = 0, 1
            self.direction = StepDirection.NorthEast
        elif sext == Sextant.NorthEast:
            self.increment_x, self.increment_y = 1, 0
            self.direction = StepDirection.East
        elif sext == Sextant.SouthEast:
            self.increment_x, self.increment_y = 1, -1
            self.direction = StepDirection.SouthEast
        elif sext == Sextant.South:
            self.increment_x, self.increment_y = 0, -1
            self.direction = StepDirection.SouthWest
        elif sext == Sextant.SouthWest:
            self.increment_x, self.increment_y = -1, 0
            self.direction = StepDirection.West
        elif sext == Sextant.NorthWest:
            self.increment_x, self.increment_y = -1, 1
            self.direction = StepDirection.NorthWest
        else:
            # Same cell (hold) or degenerate
            self.increment_x, self.increment_y = 0, 0
            if self.current_cell.id == self.next_cell.id:
                self.direction = StepDirection.North
            else:
                self.direction = StepDirection.South


# ============================================================
# INTENT
# ============================================================

class IntentOutcome(Enum):
    Granted = "Granted"
    Denied = "Denied"
    Pending = "Pending"


class DenyReason(Enum):
    CircularLoop = "CircularLoop"
    UnitConversion = "UnitConversion"
    MovementBlock = "MovementBlock"
    MovementHole = "MovementHole"
    ConversionBlock = "ConversionBlock"
    UnforeseenConsequences = "UnforeseenConsequences"


class IntentAction(Enum):
    Hold = "Hold"
    Move = "Move"
    Chase = "Chase"
    Escort = "Escort"
    March = "March"


class Intent:
    __slots__ = ('unit', 'player', 'current_cell', 'target_cell', 'target_unit',
                 'step', 'action', 'id', 'deny_reason', 'outcome', 'has_moved',
                 'parent_game')

    def __init__(self, unit, target_cell: Cell, is_marching: bool = False):
        self.unit = unit
        self.parent_game = unit.parent_game
        self.player = unit.current_player
        self.current_cell = unit.current_cell
        self.target_cell = target_cell

        # Determine target unit (only if visible)
        player_visible = self.player.get_player_visible_cells_map()
        if target_cell.id in player_visible and target_cell.current_unit:
            self.target_unit = target_cell.current_unit
        else:
            self.target_unit = None

        # Compute step
        next_cell = unit.get_closest_selectable_cell(target_cell)
        self.step = Step(unit, next_cell)

        # Determine action
        if not self.target_unit:
            self.action = IntentAction.Move
        elif self.target_unit.current_player.id != unit.current_player.id:
            self.action = IntentAction.Chase
        elif unit.current_cell.id == self.target_cell.id:
            self.action = IntentAction.Hold
        else:
            self.action = IntentAction.Escort

        if is_marching and self.action != IntentAction.Hold:
            self.target_cell = None
            self.target_unit = None
            self.action = IntentAction.March

        self.id = None
        self.deny_reason = None
        self.outcome = IntentOutcome.Pending
        self.has_moved = False

    def denied_by(self, deny_reason: DenyReason, denier=None):
        if self.outcome == IntentOutcome.Pending:
            self.outcome = IntentOutcome.Denied
            self.deny_reason = deny_reason
            self.unit.previous_intent = self
            self.unit.current_intent = None

    def granted(self):
        assert self.outcome == IntentOutcome.Pending
        next_cell = self.step.next_cell
        if next_cell.current_unit:
            if next_cell.current_unit.current_player.id == self.unit.current_player.id:
                # Defend or hold — do nothing physically
                pass
            else:
                # Convert enemy unit
                next_cell.current_unit.convert_to(self.unit.current_player, self)
        else:
            self.unit.move()
            self.has_moved = True
        self.outcome = IntentOutcome.Granted
        self.unit.previous_intent = self
        self.unit.current_intent = None

    def clone(self):
        """Clone this intent for the next round (used by AI and marching)."""
        unit = self.unit
        if (self.target_unit and self.target_unit.id != self.unit.id and
                self.target_unit.current_cell.id in self.unit.current_player.get_player_visible_cells_map()):
            return Intent(unit, self.target_unit.current_cell)
        elif (self.target_cell and not self.target_cell.is_hole and
              self.target_cell.id != unit.current_cell.id):
            return Intent(unit, self.target_cell)
        else:
            new_x = self.step.increment_x + unit.current_cell.x
            new_y = self.step.increment_y + unit.current_cell.y
            cx, cy = self.parent_game.map.get_canonical_coords(new_x, new_y)
            target = self.parent_game.map.cells[f"{cx},{cy}"]
            return Intent(unit, target, is_marching=True)


# ============================================================
# UNIT
# ============================================================

class Unit:
    _counter = 0

    def __init__(self, game, player, cell: Cell):
        assert not cell.current_unit, f"Cell {cell.id} already occupied"
        assert not cell.is_hole, f"Cell {cell.id} is a hole"
        self.parent_game = game
        self.parent_map = game.map
        self.current_player = player
        self.previous_player = None
        self.current_cell = cell
        self.previous_cell = None
        Unit._counter += 1
        self.id = f"u{Unit._counter}"
        self.current_intent: Optional[Intent] = None
        self.previous_intent: Optional[Intent] = None
        self.converted_by_intent = None
        self._selectable_cells_map = None
        self._visible_cells_map = None
        cell.set_current_unit(self)
        # The JS engine draws the emoticon of each unit. Here the units have none, but
        # the number must be drawn anyway, so that the same seed gives the same map
        game.rng.next()

    def set_target_intent(self, cell: Cell):
        intent = Intent(self, cell)
        self.parent_game.add_intent(intent)

    def set_hold_intent(self):
        intent = Intent(self, self.current_cell)
        self.parent_game.add_intent(intent)

    def set_random_intent(self, rng: random.Random):
        selectable = self.get_selectable_cells_map()
        cell = rng.choice(list(selectable.values()))
        intent = Intent(self, cell)
        self.parent_game.add_intent(intent)

    def get_selectable_cells_map(self) -> dict[str, Cell]:
        if self._selectable_cells_map is None:
            self._selectable_cells_map = {}
            for adj in self.current_cell.get_adjacent_cells():
                if not adj.is_hole:
                    self._selectable_cells_map[adj.id] = adj
        return self._selectable_cells_map

    def get_visible_cells_map(self) -> dict[str, Cell]:
        if self._visible_cells_map is None:
            self._visible_cells_map = {}
            for adj in self.current_cell.get_adjacent_cells():
                if not adj.is_hole:
                    self._visible_cells_map[adj.id] = adj
                    for adj2 in adj.get_adjacent_cells():
                        if not adj2.is_hole:
                            self._visible_cells_map[adj2.id] = adj2
        return self._visible_cells_map

    def reset_visibility(self):
        self._selectable_cells_map = None
        self._visible_cells_map = None

    def get_closest_selectable_cell(self, target_cell: Cell) -> Cell:
        if self.current_cell.id == target_cell.id:
            return self.current_cell
        target_sextant = self.current_cell.get_sextant_of(target_cell)
        selectable = self.get_selectable_cells_map()
        min_dist = self.parent_map.diameter + 1
        min_turns = 6
        best = self.current_cell
        for cell in selectable.values():
            dist = target_cell.distance_from(cell)
            cell_sextant = self.current_cell.get_sextant_of(cell)
            if cell_sextant is not None and target_sextant is not None:
                turns = get_turns_number(cell_sextant, target_sextant)
            else:
                turns = 0
            if dist < min_dist or (dist == min_dist and turns < min_turns):
                min_dist = dist
                min_turns = turns
                best = cell
        return best

    def get_farthest_selectable_cell(self, units) -> Cell:
        selectable = self.get_selectable_cells_map()
        max_dist = 0
        best = self.current_cell
        for cell in selectable.values():
            dist = sum(u.current_cell.distance_from(cell) for u in units)
            if dist > max_dist:
                max_dist = dist
                best = cell
        return best

    def move(self, cell: Cell = None):
        next_cell = cell if cell else self.current_intent.step.next_cell
        assert next_cell and not next_cell.current_unit
        self.current_cell.remove_current_unit()
        self.previous_cell = self.current_cell
        self.current_cell = next_cell
        self.current_cell.set_current_unit(self)
        self.reset_visibility()

    def convert_to(self, player, old_intent: Intent):
        if self.parent_game.cheats.get("Invulnerable"):
            return
        if self.current_intent and self.current_intent.outcome == IntentOutcome.Pending:
            self.current_intent.denied_by(DenyReason.UnitConversion, old_intent)

        # Create a synthetic inherited intent matching JS convertTo behavior:
        # clone the attacker's intent, reassign to this unit, mark Denied.
        inherited = old_intent.clone()
        inherited.player = self.current_player  # old owner (before transfer)
        inherited.unit = self
        inherited.outcome = IntentOutcome.Denied
        self.previous_intent = inherited

        # Transfer ownership
        self.current_player.remove_unit(self)
        self.previous_player = self.current_player
        self.current_player = player
        self.current_player.add_unit(self)
        self.converted_by_intent = old_intent


# ============================================================
# ROUND
# ============================================================

class Round:
    def __init__(self, round_number: int, game):
        self.round_number = round_number
        self.parent_game = game
        self.intents: dict[str, Intent] = {}
        self.granted_intents = 0
        self.total_intents = 0

    def deny_circular_intents(self):
        """Find and deny all intents forming a loop."""
        unit_id_to_intent = {}
        unit_id_to_next_unit_id = {}

        for intent in self.intents.values():
            nc = intent.step.next_cell
            if nc.current_unit and nc.current_unit is not intent.step.unit:
                unit_id_to_intent[intent.unit.id] = intent
                unit_id_to_next_unit_id[intent.unit.id] = nc.current_unit.id

        for start_id in unit_id_to_next_unit_id:
            visited = []
            visited_intents = []
            current = start_id
            while True:
                if current in visited:
                    is_loop = (current == visited[0])
                    break
                visited.append(current)
                visited_intents.append(unit_id_to_intent.get(current))
                next_id = unit_id_to_next_unit_id.get(current)
                if next_id is None:
                    break
                current = next_id

            if current == start_id and len(visited) > 0:
                # It's a loop starting from start_id
                for intent in visited_intents:
                    if intent:
                        intent.denied_by(DenyReason.CircularLoop, visited_intents)

    def satisfy_move_intents(self):
        """Resolve movement intents to empty cells iteratively."""
        changed = True
        while changed:
            # Build contested cells map
            contested = {}
            for intent in self.intents.values():
                if intent.outcome == IntentOutcome.Pending:
                    cid = intent.step.next_cell.id
                    if cid not in contested:
                        contested[cid] = []
                    contested[cid].append(intent)

            changed = False

            for cid, contestors in contested.items():
                cell = contestors[0].step.next_cell
                if cell.current_unit:
                    continue  # Occupied — handled by attack resolution

                if len(contestors) == 1:
                    if cell.is_hole:
                        contestors[0].denied_by(DenyReason.MovementHole, contestors)
                    else:
                        contestors[0].granted()
                    changed = True
                else:
                    # Multiple units contesting same empty cell — all denied
                    for c in contestors:
                        c.denied_by(DenyReason.MovementBlock, contestors)

    def satisfy_attack_intents(self):
        """Resolve attack/defend intents iteratively."""
        changed = True
        while changed:
            # Build map: contested_unit_id → {player_id → [intents]}
            contested_map = {}
            for intent in self.intents.values():
                nc = intent.step.next_cell
                target = nc.current_unit
                if (intent.outcome == IntentOutcome.Pending and
                        nc.id != intent.unit.current_cell.id and target):
                    uid = target.id
                    if uid not in contested_map:
                        contested_map[uid] = {}
                    pid = intent.unit.current_player.id
                    if pid not in contested_map[uid]:
                        contested_map[uid][pid] = []
                    contested_map[uid][pid].append(intent)

            changed = False

            for contested_uid, players in contested_map.items():
                # Find the contested unit
                contested_unit = None
                for pid_intents in players.values():
                    contested_unit = pid_intents[0].step.next_cell.current_unit
                    break

                player_ids = list(players.keys())

                if len(player_ids) == 1:
                    # Single player contesting
                    pid = player_ids[0]
                    intents = players[pid]
                    for intent in intents:
                        if intent.unit.id not in contested_map:
                            # This contestor is not itself contested
                            if pid != contested_unit.current_player.id:
                                # Enemy attack — grant
                                intent.granted()
                            else:
                                # Friendly — movement block
                                intent.denied_by(DenyReason.MovementBlock, intents)
                            changed = True
                else:
                    # Multiple players contesting — check for uncontested attackers
                    player_to_uncontested = {}
                    for pid, intents in players.items():
                        uncontested = [i for i in intents if i.unit.id not in contested_map]
                        if uncontested:
                            player_to_uncontested[pid] = uncontested

                    remaining = list(player_to_uncontested.keys())
                    if len(remaining) > 1:
                        # Multiple players with uncontested units → deny enemies, grant friendlies
                        for pid, uncontested in player_to_uncontested.items():
                            if pid != contested_unit.current_player.id:
                                for intent in uncontested:
                                    intent.denied_by(DenyReason.ConversionBlock, player_to_uncontested)
                            else:
                                for intent in uncontested:
                                    intent.granted()
                        changed = True

    def satisfy_hold_intents(self):
        """Grant all remaining pending hold intents."""
        for intent in self.intents.values():
            if (intent.outcome == IntentOutcome.Pending and
                    intent.step.next_cell.id == intent.unit.current_cell.id):
                intent.granted()

    def complete_round(self):
        """Execute the full conflict resolution pipeline."""
        self.deny_circular_intents()
        self.satisfy_move_intents()
        self.satisfy_attack_intents()
        self.satisfy_hold_intents()

        # Stats and sanity check
        self.total_intents = 0
        self.granted_intents = 0
        for intent in self.intents.values():
            self.total_intents += 1
            if intent.outcome == IntentOutcome.Granted:
                self.granted_intents += 1
            elif intent.outcome == IntentOutcome.Pending:
                intent.denied_by(DenyReason.UnforeseenConsequences, intent)


# ============================================================
# PLAYER
# ============================================================

class Player:
    _counter = 0

    def __init__(self, name: str = None):
        Player._counter += 1
        self.id = f"p{Player._counter}"
        self.name = name or f"Player {self.id}"
        self.units: dict[str, Unit] = {}
        self.starting_cell = None
        self.origin_x = 0
        self.origin_y = 0
        self.rotation = 0
        self.status = "Playing"  # Playing | Defeated | Victorious
        self.parent_game = None

    def add_unit(self, unit: Unit):
        self.units[unit.id] = unit

    def remove_unit(self, unit: Unit):
        del self.units[unit.id]

    def get_total_units(self) -> int:
        return len(self.units)

    def get_player_visible_cells_map(self) -> dict[str, Cell]:
        visible = {}
        for unit in self.units.values():
            visible.update(unit.get_visible_cells_map())
        return visible


# ============================================================
# GAME
# ============================================================

class Game:
    # Number of attempts to place a Kaleido hole orbit before giving up.
    # On exhaustion the map is left as-is and regular Snowflake placement runs.
    KALEIDO_MAX_ATTEMPTS = 30

    def __init__(self, num_players: int = 2, map_length: int = 5,
                 shape: MapShape = MapShape.Hexagon,
                 dof: MapDegreesOfFreedom = MapDegreesOfFreedom.Six,
                 pattern: str = "Kaleido",
                 max_rounds: int = 200,
                 seed: int = None,
                 cheats: dict = None):
        self.rng = SeededRandom(random.getrandbits(31) if seed is None else seed)
        self.map = HexMap(map_length, shape, dof)
        self.cheats = cheats or {}
        self.max_rounds = max_rounds
        self.units: dict[str, Unit] = {}
        self.players: list[Player] = []
        self.status = "Active"  # Active | Over
        self.round_counter = 0
        self._current_round = Round(0, self)
        self._previous_round = None

        # Reset unit counter for reproducibility
        Unit._counter = 0
        Player._counter = 0

        # Create players
        starting_cells = self.map.get_starting_cells()
        rotations = self.map.get_starting_rotations()
        for i in range(num_players):
            p = Player(f"Player{i+1}")
            p.parent_game = self
            self.players.append(p)
            if i < len(starting_cells):
                cell = starting_cells[i]
                p.starting_cell = cell
                p.origin_x = cell.x
                p.origin_y = cell.y
                if i < len(rotations):
                    p.rotation = rotations[i]
                if not cell.is_hole:
                    unit = Unit(self, p, cell)
                    p.add_unit(unit)
                    self.units[unit.id] = unit

        # Create resource (neutral) player
        self.resource_player = Player("Resource")
        self.resource_player.parent_game = self
        self.players.append(self.resource_player)

        # Kaleido: carve out an extra symmetric hole pattern before placing resources
        # (one randomly-chosen cell reflected through the same D6 orbit used by Snowflake)
        if pattern == "Kaleido":
            self._apply_kaleido_holes()

        # Place resources
        if pattern == "Snowflake" or pattern == "Kaleido":
            self._place_snowflake_resources()
        elif pattern == "Empty":
            pass

    def _apply_kaleido_holes(self) -> bool:
        """Pick one random cell (self.rng) and mark its entire D6 orbit as holes,
        regenerating until constraints are satisfied.

        Constraints enforced:
          1. The seed cell is not (0, 0) — that fixed point would yield a single
             degenerate hole.
          2. The seed cell is non-hole to begin with (picking a DoF hole would
             no-op — all its orbit members would also be DoF holes).
          3. The orbit does not overlap any starting cell (this also protects
             starting units — they're the only units on the board at this stage).
          4. After marking, all remaining non-hole cells form a single connected
             component.

        Up to Game.KALEIDO_MAX_ATTEMPTS attempts are made; on exhaustion this
        returns False and the caller falls through to regular Snowflake placement.
        """
        starting_cell_ids = {c.id for c in self.map.get_starting_cells()}
        origin_cell_id = self.map.get_cell(0, 0).id

        candidates = [
            cell for cell in self.map.cells.values()
            if not cell.is_hole
            and cell.id != origin_cell_id
            and cell.id not in starting_cell_ids
        ]

        attempts = 0
        while attempts < Game.KALEIDO_MAX_ATTEMPTS and candidates:
            attempts += 1
            pick_idx = int(self.rng.next() * len(candidates))
            seed = candidates.pop(pick_idx)  # don't retry the same seed

            orbit = self.map.get_snowflake_symmetry_cells(seed.x, seed.y)

            # Constraint (3) — reject if any orbit member is a starting cell
            if any(c.id in starting_cell_ids for c in orbit):
                continue

            # Mark all non-hole orbit members as holes; remember what we changed
            marked = []
            for c in orbit:
                if not c.is_hole:
                    c.is_hole = True
                    marked.append(c)
            if not marked:
                continue  # whole orbit was already DoF holes — no-op

            # Constraint (4) — connectivity check
            if self.map.are_non_hole_cells_connected():
                return True

            # Failed: roll back and try again
            for c in marked:
                c.is_hole = False
        return False

    def _place_snowflake_resources(self):
        """Place neutral resources following the 12-fold snowflake symmetry.
        Used by both Game.Pattern.Snowflake and Game.Pattern.Kaleido; for
        Kaleido, any extra holes have already been applied to the map so the
        placement simply skips those cells via the standard is_hole check."""
        resource = self.resource_player
        unit_count = 0
        target = self.map.default_unit_count

        # Center cell
        center = self.map.get_cell(0, 0)
        if not center.is_hole and not center.current_unit:
            u = Unit(self, resource, center)
            resource.add_unit(u)
            self.units[u.id] = u
            unit_count += 1

        while unit_count < target:
            for y in range(self.map.length):
                for x in range(self.map.length - y):
                    if unit_count < target and self.rng.next() * self.map.total_cells < target:
                        for cell in self.map.get_snowflake_symmetry_cells(x, y):
                            if not cell.current_unit and not cell.is_hole:
                                u = Unit(self, resource, cell)
                                resource.add_unit(u)
                                self.units[u.id] = u
                                unit_count += 1

    # Kept for backwards compatibility with any callers that imported the old
    # private name. New code should not call this directly.
    def _create_snowflake_pattern(self):
        self._place_snowflake_resources()

    def add_intent(self, intent: Intent):
        intent.id = intent.unit.id
        self._current_round.intents[intent.id] = intent
        intent.unit.current_intent = intent

    def get_total_units(self) -> int:
        return len(self.units)

    def play_next_round(self):
        """Advance the game by one round."""
        if self.round_counter > 0:
            for unit in self.units.values():
                if not unit.current_intent:
                    unit.set_hold_intent()

        # Resolve
        self._current_round.complete_round()

        # Check win/loss
        for player in self.players:
            if player is self.resource_player:
                continue
            if player.get_total_units() == 0:
                player.status = "Defeated"
            elif player.get_total_units() == self.get_total_units():
                player.status = "Victorious"
                self.status = "Over"

        # Check max rounds (draw)
        self.round_counter += 1
        if self.round_counter >= self.max_rounds and self.status != "Over":
            self.status = "Over"

        # Set up next round
        self._previous_round = self._current_round
        self._current_round = Round(self.round_counter, self)

    def get_active_players(self):
        """Returns non-resource players that are still playing."""
        return [p for p in self.players if p is not self.resource_player and p.status == "Playing"]

    def get_winner(self) -> Optional[Player]:
        """Returns the victorious player, or None."""
        for p in self.players:
            if p.status == "Victorious":
                return p
        return None
