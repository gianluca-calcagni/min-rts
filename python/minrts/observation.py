"""
Observation encoding for MIN-RTS RL training.
Encodes a unit's local hex neighborhood into a flat feature vector.

Observation space (per unit):
  19 cells × 7 features = 133
  + 7 (previous intent direction one-hot)
  = 140 features total

Cell features (7 per cell):
  [0] empty
  [1] friendly unit
  [2] enemy unit
  [3] hole
  [4] fog (not visible)
  [5] has friendly intent toward this cell
  [6] has enemy intent toward this cell

The observation is rotated into the player's local coordinate frame so that
the policy sees the same spatial layout regardless of which player it controls.
Ring-1 cells are rotated by `player.rotation` positions; ring-2 by `rotation*2`.
Actions are also interpreted in the player's local frame.
"""

from .engine import Game, Unit, Player, IntentOutcome


def _get_observation_cells(unit: Unit):
    """Returns list of 19 cells in the player's local frame order.
    Index 0 = self, then ring-1 (6 cells rotated), then ring-2 (12 cells rotated).
    Rotation ensures that each player's "forward" maps to the same observation index."""
    rotation = unit.current_player.rotation  # 0, 2, or 4 for hex maps

    cells = [unit.current_cell]

    # Ring 1: 6 adjacent cells, rotated so player's local-North is at index 0
    adj = unit.current_cell.get_adjacent_cells()
    for i in range(6):
        cells.append(adj[(i + rotation) % 6])

    # Ring 2: 12 cells at distance 2, rotated correspondingly
    # Ring-2 has 2 cells per sextant, so rotate by rotation*2
    ring2 = unit.current_cell._get_cells_with_distance(2)
    offset = rotation * 2
    for i in range(12):
        cells.append(ring2[(i + offset) % 12])

    return cells


def build_unit_observation(unit: Unit, game: Game) -> list[float]:
    """Build a 140-dimensional observation vector for a single unit.

    The observation is from the unit's owner's perspective:
    - friendly = same player as unit
    - enemy = different player
    - Spatial layout is rotated to the player's local frame.
    - Intent features use the PREVIOUS round's intents (what happened last turn),
      not the partially-built current round.
    """
    # Build visibility map without mutating the cached one
    visible_map = dict(unit.get_visible_cells_map())
    visible_map[unit.current_cell.id] = unit.current_cell

    # Build intent maps from the PREVIOUS round (complete, consistent data)
    friendly_intent_cells = set()
    enemy_intent_cells = set()
    if game._previous_round is not None:
        for intent in game._previous_round.intents.values():
            target_id = intent.step.next_cell.id
            if intent.unit.current_player.id == unit.current_player.id:
                friendly_intent_cells.add(target_id)
            else:
                # Only show enemy intents if the intent's unit was visible
                if intent.unit.current_cell.id in visible_map:
                    enemy_intent_cells.add(target_id)

    obs_cells = _get_observation_cells(unit)
    features = []

    for cell in obs_cells:
        if cell.is_hole:
            features.extend([0, 0, 0, 1, 0, 0, 0])
        elif cell.id not in visible_map:
            features.extend([0, 0, 0, 0, 1, 0, 0])
        elif cell.current_unit is None:
            fi = 1.0 if cell.id in friendly_intent_cells else 0.0
            ei = 1.0 if cell.id in enemy_intent_cells else 0.0
            features.extend([1, 0, 0, 0, 0, fi, ei])
        elif cell.current_unit.current_player.id == unit.current_player.id:
            fi = 1.0 if cell.id in friendly_intent_cells else 0.0
            ei = 1.0 if cell.id in enemy_intent_cells else 0.0
            features.extend([0, 1, 0, 0, 0, fi, ei])
        else:
            fi = 1.0 if cell.id in friendly_intent_cells else 0.0
            ei = 1.0 if cell.id in enemy_intent_cells else 0.0
            features.extend([0, 0, 1, 0, 0, fi, ei])

    # Append previous intent direction (one-hot, 7 values: hold + 6 directions)
    # Uses previous_intent (what this unit did last round), since current_intent
    # is not yet set at observation time.
    direction_onehot = [0.0] * 7
    prev = unit.previous_intent
    if prev is not None:
        dir_name = prev.step.direction.value
        # Map direction to local-frame index using player rotation
        dir_map = {
            "north": -1,       # hold — special
            "north-east": 0,
            "east": 1,
            "south-east": 2,
            "south-west": 3,
            "west": 4,
            "north-west": 5,
        }
        global_idx = dir_map.get(dir_name, -1)
        if global_idx == -1:
            direction_onehot[0] = 1.0  # hold
        else:
            # Rotate to local frame: subtract player rotation
            local_idx = (global_idx - unit.current_player.rotation) % 6
            direction_onehot[local_idx + 1] = 1.0  # +1 because slot 0 is hold
    else:
        direction_onehot[0] = 1.0  # hold (no previous intent)
    features.extend(direction_onehot)

    assert len(features) == 140, f"Expected 140 features, got {len(features)}"
    return features


def build_all_observations(game: Game, player: Player) -> dict[str, list[float]]:
    """Build observations for all units owned by a player.
    Returns dict: unit_id → 140-dim feature vector."""
    obs = {}
    for unit_id, unit in player.units.items():
        obs[unit_id] = build_unit_observation(unit, game)
    return obs


# Action space: 7 actions
# 0 = Hold, 1-6 = move in direction (player-local frame)
# The mapping is: action i (1-6) → adjacent cell at ring-1 index (i-1),
# which after rotation corresponds to the player's local direction.
# In order: north-east, east, south-east, south-west, west, north-west.
ACTION_HOLD = 0


def apply_action(unit: Unit, action: int, game: Game):
    """Apply an action (0-6) to a unit by setting the appropriate intent.

    Actions are in the player's local frame. Action 1 means "move toward
    the cell at observation ring-1 index 0", which is the player's local north-east
    (global adj index = rotation).
    """
    if action == 0:
        unit.set_hold_intent()
    else:
        ordered_adj = unit.current_cell.get_adjacent_cells()
        rotation = unit.current_player.rotation
        # Action i (1-6) maps to local direction index (i-1),
        # which in the global adjacency list is at (i-1 + rotation) % 6
        global_idx = (action - 1 + rotation) % 6
        target_cell = ordered_adj[global_idx]
        if target_cell.is_hole:
            unit.set_hold_intent()
        else:
            unit.set_target_intent(target_cell)
