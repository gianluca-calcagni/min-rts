"""
What a unit knows, for the programs that join a server as any other player does (play.py).

It must always be the same as Bot.getObservation() in bots.js. The training does not use
this file: its observations come from the JS side, together with the games.
See "Observation space" in docs/ARCHITECTURE.md.
"""

from .hex_map import DIRECTIONS, STEPS, HexMap

# Cells two steps away from a unit, in local coordinates, clockwise from north-east
_FAR = [(-1, 2), (0, 2), (1, 1), (2, 0), (2, -1), (2, -2),
        (1, -2), (0, -2), (-1, -1), (-2, 0), (-2, 1), (-2, 2)]


class Observer:
    """The eyes of one player. All the coordinates are those of the messages it receives."""

    def __init__(self, game_init: dict):
        """Start from the first message of the server."""
        config = game_init["mapConfig"]
        self._unit_properties = game_init["module"]["unitProperties"]
        self._player_properties = game_init["module"]["playerProperties"]
        self._map = HexMap(config["length"], config["shape"])
        self._get_cell = self._map.get_cell
        self._holes = set()
        self._add_holes(game_init["holeCells"])
        self.update(game_init["initialState"])

    def _add_holes(self, cell_ids: list) -> None:
        self._holes.update(tuple(map(int, cell_id.split(","))) for cell_id in cell_ids)

    def update(self, state: dict) -> None:
        """Take note of the result of a round."""
        self._add_holes(state["visibleHoles"])
        self._units = {(unit["x"], unit["y"]): unit for unit in state["visibleUnits"]}
        self._stats = state["playerStats"]
        self._events = {event["unitId"]: event for event in state["events"]}
        self._friendly_targets = {(event["toX"], event["toY"]) for unit in self._units.values()
                                  if unit["isFriendly"] and (event := self._events.get(unit["unitId"]))}

    def observe(self, unit: dict) -> list:
        """What one of the friendly units knows: 140 numbers, either 0 or 1, followed by those
        about the properties that the units and the players have in this module."""
        x, y = unit["x"], unit["y"]
        near = [self._get_cell(x + dx, y + dy) for dx, dy in STEPS]
        far = [self._get_cell(x + dx, y + dy) for dx, dy in _FAR]

        # The rules decide how many steps a unit sees, and in which directions, but never through the
        # holes. Whoever does not look all around sees only what is farther and farther ahead
        directions = unit["sightDirections"]
        visible = {(x, y)}
        last_cells = visible
        for step in range(1, unit["sight"] + 1):
            last_cells = {self._get_cell(cell[0] + dx, cell[1] + dy)
                          for cell in last_cells for direction, (dx, dy) in zip(DIRECTIONS, STEPS)
                          if step > 1 or directions is None or direction in directions} - self._holes - visible
            if directions is not None:
                last_cells = {cell for cell in last_cells if self._map.get_distance((x, y), cell) == step}
            visible = visible | last_cells
        visible |= {tuple(map(int, cell_id.split(","))) for cell_id in unit["revealedCells"]}

        enemy_targets = set()
        for cell in visible.intersection([(x, y)] + near + far):
            other = self._units.get(cell)
            event = self._events.get(other["unitId"]) if other and not other["isFriendly"] else None
            if event:
                enemy_targets.add((event["toX"], event["toY"]))

        # Seven numbers for each cell: empty, friendly unit, enemy unit, hole, fog,
        # targeted by a friendly unit, targeted by an enemy
        numbers = []
        for cell in [(x, y)] + near + far:
            is_visible = cell in visible
            other = self._units.get(cell)
            numbers += [
                is_visible and not other,
                is_visible and bool(other) and other["isFriendly"],
                is_visible and bool(other) and not other["isFriendly"],
                cell in self._holes,
                cell not in self._holes and not is_visible,
                is_visible and cell in self._friendly_targets,
                is_visible and cell in enemy_targets,
            ]

        # Seven more numbers for the last step of the unit: either it held, or its direction
        event = self._events.get(unit["unitId"])
        last_direction = event["direction"] if event else None
        numbers.append(last_direction not in DIRECTIONS)
        numbers += [direction == last_direction for direction in DIRECTIONS]

        # One more number for each value of each property, and for each cell
        for name, unit_property in self._unit_properties.items():
            for cell in [(x, y)] + near + far:
                other = self._units.get(cell) if cell in visible else None
                numbers += [bool(other) and value == other["properties"].get(name) for value in unit_property["values"]]

        # One more number for each level of each property of the player
        for name, player_property in self._player_properties.items():
            numbers += [self._stats["properties"][name] >= level * self._stats["playerUnitCount"]
                        for level in player_property["levels"]]
        return [int(number) for number in numbers]

    def get_command(self, unit: dict, action: int) -> dict:
        """Translate an action into a command for the server: 0 is to hold, 1-6 are the
        directions clockwise from north-east. Whoever wants to enter a hole holds too, as in
        the training: the server would look for a way around it."""
        x, y = unit["x"], unit["y"]
        if action > 0:
            dx, dy = STEPS[action - 1]
            x, y = self._get_cell(x + dx, y + dy)
        if action == 0 or (x, y) in self._holes:
            return {"unitId": unit["unitId"], "commandType": "Hold"}
        return {"unitId": unit["unitId"], "commandType": "Move", "targetX": x, "targetY": y}
