"""
What a unit knows, for the programs that join a server as any other player does (play.py).

It must always be the same as Bot.getObservation() in bots.js. The training does not use
this file: its observations come from the JS side, together with the games.
See "Observation space" in docs/ARCHITECTURE.md.
"""

# Cells around a unit, in local coordinates: first those next to it, then those two steps
# away, clockwise from north-east
_NEAR = [(0, 1), (1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1)]
_FAR = [(-1, 2), (0, 2), (1, 1), (2, 0), (2, -1), (2, -2),
        (1, -2), (0, -2), (-1, -1), (-2, 0), (-2, 1), (-2, 2)]

_DIRECTIONS = ["north-east", "east", "south-east", "south-west", "west", "north-west"]


class Observer:
    """The eyes of one player. All the coordinates are those of the messages it receives."""

    def __init__(self, game_init: dict):
        """Start from the first message of the server."""
        self._length = game_init["mapConfig"]["length"]
        shape = game_init["mapConfig"]["shape"]
        self._is_hexagon = "Hexagon" in shape

        # The steps that bring back to the map whoever goes beyond one of its edges
        length, diameter = self._length, 2 * self._length - 1
        if self._is_hexagon:
            step = (length, length - 1) if shape == "Hexagon" else (length - 1, length)
            self._returns = [(0, 0)]
            for _ in range(6):
                self._returns.append(step)
                step = (step[0] + step[1], -step[0])    # rotate by 60 degrees
        else:
            self._returns = [(x, y) for x in (0, diameter, -diameter) for y in (0, diameter, -diameter)]

        self._holes = set()
        self._add_holes(game_init["holeCells"])
        self.update(game_init["initialState"])

    def _add_holes(self, cell_ids: list) -> None:
        self._holes.update(tuple(map(int, cell_id.split(","))) for cell_id in cell_ids)

    def _is_inside(self, x: int, y: int) -> bool:
        return max(abs(x), abs(y), abs(x + y) if self._is_hexagon else 0) < self._length

    def _get_cell(self, x: int, y: int) -> tuple:
        """The map has no borders: whoever crosses an edge comes back from the other side."""
        return next((x + dx, y + dy) for dx, dy in self._returns if self._is_inside(x + dx, y + dy))

    def update(self, state: dict) -> None:
        """Take note of the result of a round."""
        self._add_holes(state["visibleHoles"])
        self._units = {(unit["x"], unit["y"]): unit for unit in state["visibleUnits"]}
        self._events = {event["unitId"]: event for event in state["events"]}
        self._friendly_targets = {(event["toX"], event["toY"]) for unit in self._units.values()
                                  if unit["isFriendly"] and (event := self._events.get(unit["unitId"]))}

    def observe(self, unit: dict) -> list:
        """What one of the friendly units knows: 140 numbers, either 0 or 1."""
        x, y = unit["x"], unit["y"]
        near = [self._get_cell(x + dx, y + dy) for dx, dy in _NEAR]
        far = [self._get_cell(x + dx, y + dy) for dx, dy in _FAR]

        # A unit sees up to two steps away, but not through the holes
        visible = {(x, y)}
        for cell in near:
            if cell not in self._holes:
                visible.add(cell)
                visible.update(self._get_cell(cell[0] + dx, cell[1] + dy) for dx, dy in _NEAR)
        visible -= self._holes

        enemy_targets = set()
        for cell in visible:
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
        numbers.append(last_direction not in _DIRECTIONS)
        numbers += [direction == last_direction for direction in _DIRECTIONS]
        return [int(number) for number in numbers]

    def get_command(self, unit: dict, action: int) -> dict:
        """Translate an action into a command for the server: 0 is to hold, 1-6 are the
        directions clockwise from north-east. Whoever wants to enter a hole holds too, as in
        the training: the server would look for a way around it."""
        x, y = unit["x"], unit["y"]
        if action > 0:
            dx, dy = _NEAR[action - 1]
            x, y = self._get_cell(x + dx, y + dy)
        if action == 0 or (x, y) in self._holes:
            return {"unitId": unit["unitId"], "commandType": "Hold"}
        return {"unitId": unit["unitId"], "commandType": "Move", "targetX": x, "targetY": y}
