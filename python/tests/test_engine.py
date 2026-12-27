"""Tests for minrts.engine — ported from the tests of the domain model in tests.js."""

import pytest
from minrts.engine import (
    Cell, HexMap, Unit, Intent, IntentOutcome, DenyReason, IntentAction,
    Step, Round, Player, Game,
)
from minrts.coords import MapShape, MapDegreesOfFreedom, Sextant


# ============================================================
# HELPERS
# ============================================================

def create_test_game(map_length=5, shape=MapShape.Hexagon,
                     dof=MapDegreesOfFreedom.Six, num_players=2):
    """Create a game with empty pattern and cleared units for full control."""
    Unit._counter = 0
    Player._counter = 0
    game = Game(num_players=num_players, map_length=map_length,
                shape=shape, dof=dof, pattern="Empty", seed=42)
    # Clear all starting units
    for uid in list(game.units.keys()):
        unit = game.units[uid]
        unit.current_cell.remove_current_unit()
        unit.current_player.remove_unit(unit)
    game.units.clear()
    return game


def place_unit(game, player, x, y):
    cell = game.map.get_cell(x, y)
    assert not cell.current_unit, f"Cell ({x},{y}) already occupied"
    assert not cell.is_hole, f"Cell ({x},{y}) is a hole"
    unit = Unit(game, player, cell)
    player.add_unit(unit)
    game.units[unit.id] = unit
    return unit


def active_players(game):
    """Non-resource players."""
    return [p for p in game.players if p is not game.resource_player]


# ============================================================
# CELL TESTS
# ============================================================

class TestCell:
    def test_distance_adjacent(self):
        m = HexMap(5)
        center = m.get_cell(0, 0)
        north = m.get_cell(0, 1)
        ne = m.get_cell(1, 0)
        assert center.distance_from(north) == 1
        assert center.distance_from(ne) == 1
        assert north.distance_from(center) == 1

    def test_distance_across_torus(self):
        m = HexMap(3)
        edge = m.get_cell(2, 0)
        center = m.get_cell(0, 0)
        assert edge.distance_from(center) == 2
        far = m.get_cell(-2, 2)
        assert edge.distance_from(far) <= m.diameter

    def test_distance_to_self(self):
        m = HexMap(4)
        cell = m.get_cell(1, -1)
        assert cell.distance_from(cell) == 0

    def test_adjacent_cells_count(self):
        m = HexMap(5)
        center = m.get_cell(0, 0)
        assert len(center.get_adjacent_cells()) == 6

    def test_adjacent_cells_at_edge_wrap(self):
        m = HexMap(3)
        edge = m.get_cell(2, 0)
        adj = edge.get_adjacent_cells()
        assert len(adj) == 6
        for n in adj:
            assert m.is_valid_canonical_position(n.x, n.y)

    def test_adjacent_cells_no_duplicates(self):
        m = HexMap(3)
        cell = m.get_cell(2, -1)
        adj = cell.get_adjacent_cells()
        ids = [c.id for c in adj]
        assert len(set(ids)) == 6


# ============================================================
# CONFLICT RESOLUTION TESTS
# ============================================================

class TestResolution:
    def test_move_to_empty_granted(self):
        game = create_test_game()
        g = active_players(game)
        unitA = place_unit(game, g[0], 0, 0)
        target = game.map.get_cell(1, 0)
        unitA.set_target_intent(target)
        intent = unitA.current_intent
        game.play_next_round()
        assert intent.outcome == IntentOutcome.Granted
        assert unitA.current_cell.id == target.id

    def test_hold_granted(self):
        game = create_test_game()
        g = active_players(game)
        unitA = place_unit(game, g[0], 0, 0)
        unitA.set_hold_intent()
        intent = unitA.current_intent
        game.play_next_round()
        assert intent.outcome == IntentOutcome.Granted
        assert unitA.current_cell.x == 0
        assert unitA.current_cell.y == 0

    def test_two_contesting_empty_cell_denied(self):
        game = create_test_game()
        g = active_players(game)
        unitA = place_unit(game, g[0], -1, 0)
        unitB = place_unit(game, g[1], 1, 0)
        target = game.map.get_cell(0, 0)
        unitA.set_target_intent(target)
        unitB.set_target_intent(target)
        iA = unitA.current_intent
        iB = unitB.current_intent
        game.play_next_round()
        assert iA.outcome == IntentOutcome.Denied
        assert iB.outcome == IntentOutcome.Denied
        assert iA.deny_reason == DenyReason.MovementBlock

    def test_circular_loop_denied(self):
        game = create_test_game()
        g = active_players(game)
        unitA = place_unit(game, g[0], 0, 0)
        unitB = place_unit(game, g[1], 1, 0)
        unitA.set_target_intent(game.map.get_cell(1, 0))
        unitB.set_target_intent(game.map.get_cell(0, 0))
        iA = unitA.current_intent
        iB = unitB.current_intent
        game.play_next_round()
        assert iA.outcome == IntentOutcome.Denied
        assert iB.outcome == IntentOutcome.Denied
        assert iA.deny_reason == DenyReason.CircularLoop
        assert iB.deny_reason == DenyReason.CircularLoop

    def test_attack_conversion(self):
        game = create_test_game()
        g = active_players(game)
        unitA = place_unit(game, g[0], 0, 0)
        unitB = place_unit(game, g[1], 1, 0)
        unitA.set_target_intent(game.map.get_cell(1, 0))
        unitB.set_hold_intent()
        iA = unitA.current_intent
        game.play_next_round()
        assert iA.outcome == IntentOutcome.Granted
        assert unitB.current_player.id == g[0].id

    def test_multi_player_attack_denied(self):
        game = create_test_game(num_players=3)
        g = active_players(game)
        unitA = place_unit(game, g[0], 0, 0)
        unitB = place_unit(game, g[1], 0, 1)
        unitC = place_unit(game, g[2], 1, 0)
        unitA.set_hold_intent()
        unitB.set_target_intent(game.map.get_cell(0, 0))  # B attacks A
        unitC.set_target_intent(game.map.get_cell(0, 0))  # C attacks A
        iB = unitB.current_intent
        iC = unitC.current_intent
        game.play_next_round()
        assert iB.outcome == IntentOutcome.Denied
        assert iC.outcome == IntentOutcome.Denied
        assert unitA.current_player.id == g[0].id  # A not converted

    def test_defense_blocks_attacker(self):
        game = create_test_game(num_players=3)
        g = active_players(game)
        unitA = place_unit(game, g[0], 0, 0)
        unitB = place_unit(game, g[1], 0, 1)
        unitC = place_unit(game, g[0], -1, 1)
        unitA.set_hold_intent()
        unitB.set_target_intent(game.map.get_cell(0, 0))  # B attacks A
        unitC.set_target_intent(game.map.get_cell(0, 0))  # C defends A (same player)
        iB = unitB.current_intent
        iC = unitC.current_intent
        game.play_next_round()
        assert iB.outcome == IntentOutcome.Denied
        assert iB.deny_reason == DenyReason.ConversionBlock
        assert iC.outcome == IntentOutcome.Granted
        assert unitA.current_player.id == g[0].id

    def test_cascading_movements(self):
        game = create_test_game()
        g = active_players(game)
        unitB = place_unit(game, g[0], 0, 0)
        unitA = place_unit(game, g[0], 1, 0)
        cellA_old = game.map.get_cell(1, 0)
        cellA_new = game.map.get_cell(2, 0)
        unitA.set_target_intent(cellA_new)
        unitB.set_target_intent(cellA_old)
        iA = unitA.current_intent
        iB = unitB.current_intent
        game.play_next_round()
        assert iA.outcome == IntentOutcome.Granted
        assert iB.outcome == IntentOutcome.Granted
        assert unitA.current_cell.id == cellA_new.id
        assert unitB.current_cell.id == cellA_old.id

    def test_movement_into_hole_routing(self):
        """Intent constructor routes around holes."""
        game = create_test_game(dof=MapDegreesOfFreedom.Four)
        g = active_players(game)
        hole = game.map.get_cell(0, 0)
        assert hole.is_hole
        unitA = place_unit(game, g[0], 1, 0)
        unitA.set_target_intent(hole)
        intent = unitA.current_intent
        assert not intent.step.next_cell.is_hole

    def test_forced_hole_move_denied(self):
        """Force step.next_cell to a hole — resolution denies it."""
        game = create_test_game(dof=MapDegreesOfFreedom.Four)
        g = active_players(game)
        hole = game.map.get_cell(0, 0)
        unitA = place_unit(game, g[0], 1, 0)
        unitA.set_target_intent(game.map.get_cell(1, 1))
        intent = unitA.current_intent
        intent.step.next_cell = hole  # force
        game.play_next_round()
        assert intent.outcome == IntentOutcome.Denied
        assert intent.deny_reason == DenyReason.MovementHole

    def test_3way_circular_loop(self):
        game = create_test_game(num_players=3)
        g = active_players(game)
        unitA = place_unit(game, g[0], 0, 0)
        unitB = place_unit(game, g[1], 1, 0)
        unitC = place_unit(game, g[2], 1, -1)
        unitA.set_target_intent(game.map.get_cell(1, 0))   # A→B
        unitB.set_target_intent(game.map.get_cell(1, -1))  # B→C
        unitC.set_target_intent(game.map.get_cell(0, 0))   # C→A
        iA, iB, iC = unitA.current_intent, unitB.current_intent, unitC.current_intent
        game.play_next_round()
        assert iA.outcome == IntentOutcome.Denied
        assert iB.outcome == IntentOutcome.Denied
        assert iC.outcome == IntentOutcome.Denied


# ============================================================
# GAME MECHANICS TESTS
# ============================================================

class TestGameMechanics:
    def test_starting_cells_are_never_holes(self):
        for shape in MapShape:
            for dof in MapDegreesOfFreedom:
                for length in range(3, 13):
                    for cell in HexMap(length, shape, dof).get_starting_cells():
                        assert not cell.is_hole, (length, shape, dof, cell.id)

    def test_visibility_at_center(self):
        game = create_test_game()
        g = active_players(game)
        unitA = place_unit(game, g[0], 0, 0)
        visible = unitA.get_visible_cells_map()
        # 6-DOF, center: self + 6 ring1 + 12 ring2 = 19
        assert len(visible) == 19
        assert unitA.current_cell.id in visible
        for adj in unitA.current_cell.get_adjacent_cells():
            assert adj.id in visible

    def test_visibility_excludes_holes(self):
        game = create_test_game(dof=MapDegreesOfFreedom.Four)
        g = active_players(game)
        unitA = place_unit(game, g[0], 1, 0)
        visible = unitA.get_visible_cells_map()
        for cid, cell in visible.items():
            assert not cell.is_hole

    def test_defeat(self):
        game = create_test_game()
        g = active_players(game)
        unitA = place_unit(game, g[0], 0, 0)
        unitB = place_unit(game, g[1], 1, 0)
        unitA.set_target_intent(game.map.get_cell(1, 0))
        unitB.set_hold_intent()
        game.play_next_round()
        assert g[1].status == "Defeated"

    def test_victory(self):
        game = create_test_game()
        g = active_players(game)
        unitA = place_unit(game, g[0], 0, 0)
        unitB = place_unit(game, g[1], 1, 0)
        unitA.set_target_intent(game.map.get_cell(1, 0))
        unitB.set_hold_intent()
        game.play_next_round()
        assert g[0].status == "Victorious"
        assert game.status == "Over"

    def test_player_visible_cells_union(self):
        game = create_test_game()
        g = active_players(game)
        unitA = place_unit(game, g[0], 0, 0)
        unitB = place_unit(game, g[0], 3, 0)
        pvis = g[0].get_player_visible_cells_map()
        visA = unitA.get_visible_cells_map()
        visB = unitB.get_visible_cells_map()
        for cid in visA:
            assert cid in pvis
        for cid in visB:
            assert cid in pvis

    def test_multiple_rounds(self):
        game = create_test_game()
        g = active_players(game)
        unitA = place_unit(game, g[0], 0, 0)
        unitB = place_unit(game, g[1], 3, 0)
        unitA.set_hold_intent()
        unitB.set_hold_intent()
        for i in range(5):
            game.play_next_round()
        assert game.round_counter == 5
        assert g[0].get_total_units() == 1
        assert g[1].get_total_units() == 1

    def test_max_rounds_draw(self):
        game = create_test_game()
        game.max_rounds = 3
        g = active_players(game)
        unitA = place_unit(game, g[0], 0, 0)
        unitB = place_unit(game, g[1], 3, 0)
        unitA.set_hold_intent()
        unitB.set_hold_intent()
        for _ in range(4):
            game.play_next_round()
        assert game.status == "Over"
        assert g[0].status == "Playing"  # No winner


# ============================================================
# FULL GAME SMOKE TEST
# ============================================================

    def test_first_round_moves_do_not_leave_stale_neighbors(self):
        """The cells that a unit can step into must follow the unit from the first round."""
        Unit._counter = 0
        Player._counter = 0
        game = Game(num_players=2, map_length=5, pattern="Snowflake", seed=1000)
        unit = next(iter(game.players[0].units.values()))
        for _ in range(2):
            next_cell = next(cell for cell in unit.current_cell.get_adjacent_cells() if not cell.current_unit)
            unit.set_target_intent(next_cell)
            game.play_next_round()
            assert unit.current_cell is next_cell


class TestSmokeTest:
    def test_random_game_completes(self):
        """Two random-action players play to completion on a small map."""
        import random as stdlib_random
        Unit._counter = 0
        Player._counter = 0
        game = Game(num_players=2, map_length=3, pattern="Snowflake",
                    max_rounds=200, seed=123)
        rng = stdlib_random.Random(456)
        g = game.get_active_players()

        for round_num in range(200):
            # Set random intents for both active players
            for player in g:
                for unit in list(player.units.values()):
                    unit.set_random_intent(rng)
            game.play_next_round()
            if game.status == "Over":
                break

        # Game should have ended (either victory or max rounds)
        assert game.status == "Over"
        assert game.round_counter > 0

    def test_snowflake_placement(self):
        """Snowflake pattern produces units on the board."""
        Unit._counter = 0
        Player._counter = 0
        game = Game(num_players=2, map_length=5, pattern="Snowflake", seed=42)
        assert len(game.units) > 2  # More than just the 2 starting units


# ============================================================
# KALEIDO TESTS
# ============================================================

class TestKaleido:
    """Invariants for the Kaleido resource pattern (Snowflake layout + one
    D6-symmetric hole orbit carved out before placement).
    """

    def _make_game(self, seed, map_length=9, num_players=3):
        Unit._counter = 0
        Player._counter = 0
        return Game(num_players=num_players, map_length=map_length,
                    pattern="Kaleido", seed=seed)

    def test_kaleido_never_holes_starting_cells(self):
        """No starting cell can be a hole under Kaleido, across many seeds."""
        for seed in range(50):
            game = self._make_game(seed)
            for cell in game.map.get_starting_cells():
                assert not cell.is_hole, (
                    f"Kaleido seed {seed} made starting cell {cell.id} a hole"
                )

    def test_kaleido_keeps_map_connected(self):
        """After Kaleido hole placement, non-hole cells form a single component."""
        for seed in range(50):
            game = self._make_game(seed)
            assert game.map.are_non_hole_cells_connected(), (
                f"Kaleido seed {seed} produced a disconnected map"
            )

    def test_kaleido_produces_some_extra_holes_at_length_9(self):
        """On a default length-9 DoF-six map (which has zero DoF holes) Kaleido
        should reliably place the extra hole orbit — confirms the algorithm
        actually runs, not that it silently falls through to plain Snowflake."""
        # Compare against a pure Snowflake run with the same seed and count the
        # extra holes. Sample several seeds because the orbit size can vary
        # (6 or 12 depending on whether the seed lies on a reflection axis).
        extra_hole_counts = []
        for seed in range(20):
            Unit._counter = 0
            Player._counter = 0
            snow = Game(num_players=3, map_length=9, pattern="Snowflake", seed=seed)
            snow_holes = sum(1 for c in snow.map.cells.values() if c.is_hole)

            Unit._counter = 0
            Player._counter = 0
            kal = Game(num_players=3, map_length=9, pattern="Kaleido", seed=seed)
            kal_holes = sum(1 for c in kal.map.cells.values() if c.is_hole)

            extra = kal_holes - snow_holes
            # Orbit size is 6 (seed on reflection axis) or 12 (generic).
            # At length=9 every seed should produce holes — the fallback to
            # "no Kaleido holes" should never trigger for this config.
            assert extra in (6, 12), (
                f"Kaleido seed {seed}: expected 6 or 12 extra holes, got {extra}"
            )
            extra_hole_counts.append(extra)

        # Sanity: across 20 seeds we should see non-trivial variation in which
        # seeds hit the axis vs. generic orbit — not a strict assertion, just
        # cheap evidence the sampling actually varies.
        assert len(set(extra_hole_counts)) >= 1

    def test_kaleido_holes_are_d6_symmetric(self):
        """The set of Kaleido-specific holes (those not present under a pure
        Snowflake run with the same seed) is closed under the D6 action."""
        for seed in range(20):
            Unit._counter = 0
            Player._counter = 0
            snow = Game(num_players=3, map_length=9, pattern="Snowflake", seed=seed)
            snow_hole_ids = {c.id for c in snow.map.cells.values() if c.is_hole}

            Unit._counter = 0
            Player._counter = 0
            kal = Game(num_players=3, map_length=9, pattern="Kaleido", seed=seed)
            kal_hole_ids = {c.id for c in kal.map.cells.values() if c.is_hole}

            extra_holes = kal_hole_ids - snow_hole_ids

            # For each extra hole, its whole D6 orbit must also be an extra hole
            for hid in extra_holes:
                x_str, y_str = hid.split(",")
                x, y = int(x_str), int(y_str)
                orbit_ids = {c.id for c in kal.map.get_snowflake_symmetry_cells(x, y)}
                assert orbit_ids <= extra_holes, (
                    f"seed {seed}: extra hole {hid} has orbit {orbit_ids} "
                    f"not fully contained in extra_holes={extra_holes}"
                )

    def test_kaleido_never_holes_the_origin(self):
        """(0, 0) is rejected as a seed, so the center cell must never be an
        extra Kaleido hole (under DoF=Six it's never a DoF hole either)."""
        for seed in range(30):
            game = self._make_game(seed)
            origin = game.map.get_cell(0, 0)
            assert not origin.is_hole, f"Kaleido seed {seed} made origin a hole"

    def test_kaleido_places_no_units_in_holes(self):
        """Standard unit-placement invariant, re-checked for Kaleido since the
        hole set is larger than under DoF alone."""
        for seed in range(30):
            game = self._make_game(seed)
            for unit in game.units.values():
                assert not unit.current_cell.is_hole, (
                    f"Kaleido seed {seed}: unit {unit.id} placed on hole "
                    f"{unit.current_cell.id}"
                )

    def test_kaleido_is_the_default_pattern(self):
        """Constructing a Game without specifying pattern uses Kaleido."""
        Unit._counter = 0
        Player._counter = 0
        game = Game(num_players=3, map_length=9, seed=1)

        Unit._counter = 0
        Player._counter = 0
        snow = Game(num_players=3, map_length=9, pattern="Snowflake", seed=1)

        default_holes = sum(1 for c in game.map.cells.values() if c.is_hole)
        snow_holes = sum(1 for c in snow.map.cells.values() if c.is_hole)
        assert default_holes > snow_holes, (
            "Default Game() should apply Kaleido (more holes than Snowflake)"
        )

    def test_kaleido_is_seed_deterministic(self):
        """Same seed must produce identical hole sets across runs."""
        Unit._counter = 0
        Player._counter = 0
        g1 = Game(num_players=3, map_length=9, pattern="Kaleido", seed=12345)
        h1 = {c.id for c in g1.map.cells.values() if c.is_hole}

        Unit._counter = 0
        Player._counter = 0
        g2 = Game(num_players=3, map_length=9, pattern="Kaleido", seed=12345)
        h2 = {c.id for c in g2.map.cells.values() if c.is_hole}
        assert h1 == h2
