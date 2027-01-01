"""
The shape of the map: it has no borders, so whoever crosses an edge comes back from the other side.
The same calculations are in src/shared/utils.js.
"""

# Steps towards the adjacent cells, clockwise from north-east
STEPS = [(0, 1), (1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1)]
DIRECTIONS = ["north-east", "east", "south-east", "south-west", "west", "north-west"]


class HexMap:
    """The cells of a map, each one with its coordinates (x, y)."""

    def __init__(self, length: int, shape: str):
        self.length = length
        self.is_hexagon = "Hexagon" in shape

        # The steps that bring back to the map whoever goes beyond one of its edges
        diameter = 2 * length - 1
        if self.is_hexagon:
            step = (length, length - 1) if shape == "Hexagon" else (length - 1, length)
            self._returns = [(0, 0)]
            for _ in range(6):
                self._returns.append(step)
                step = (step[0] + step[1], -step[0])    # rotate by 60 degrees
        else:
            self._returns = [(x, y) for x in (0, diameter, -diameter) for y in (0, diameter, -diameter)]

    def is_inside(self, x: int, y: int) -> bool:
        return max(abs(x), abs(y), abs(x + y) if self.is_hexagon else 0) < self.length

    def get_cell(self, x: int, y: int) -> tuple:
        """The cell at some coordinates, even if they are beyond the edges."""
        return next((x + dx, y + dy) for dx, dy in self._returns if self.is_inside(x + dx, y + dy))

    def get_distance(self, start: tuple, end: tuple) -> int:
        """The number of steps between two cells, across the edges too, as if there were no holes."""
        x, y = self.get_cell(end[0] - start[0], end[1] - start[1])
        return min(max(abs(x + dx), abs(y + dy), abs(x + dx + y + dy)) for dx, dy in self._returns)

    def get_cells(self) -> list:
        """All the cells, always in the same order."""
        side = range(1 - self.length, self.length)
        return [(x, y) for x in side for y in side if self.is_inside(x, y)]
