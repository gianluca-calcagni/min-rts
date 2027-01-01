"""Tests for the documents: their links work, and the two catalogues tell the same story."""

import os
import re

from minrts.modules import MODULES

_ROOT = os.path.join(MODULES, "..")
_IGNORED = {"unpublished", "trainings", "node_modules"}


def _read_pairs(file_name: str, column: str) -> set:
    """From all the tables with a column of that name: the name of each row, with each of the names in that column."""
    pairs, position = set(), None
    with open(os.path.join(_ROOT, "docs", file_name), encoding="utf-8") as file:
        for line in file:
            cells = [cell.strip(" *") for cell in line.strip("|\n ").split(" | ")]
            if not line.startswith("|"):
                position = None
            elif column in cells:
                position = cells.index(column)
            elif position is not None and not line.startswith("|--"):
                pairs |= {(cells[0], name) for name in cells[position].split(", ")}
    return pairs


def test_the_tactics_and_the_games_agree():
    """Each tactic names its games, and each game names its tactics: nobody can forget one of the two."""
    games = _read_pairs("TACTICS.md", "Games")
    assert len(games) > 100
    assert games == {(tactic, game) for game, tactic in _read_pairs("GAMES.md", "What it encourages")}


def test_no_link_is_broken():
    broken = []
    for folder, folders, files in os.walk(_ROOT):
        folders[:] = [name for name in folders if name not in _IGNORED and not name.startswith(".")]
        for name in files:
            if not name.endswith(".md"):
                continue
            with open(os.path.join(folder, name), encoding="utf-8") as file:
                links = re.findall(r"\]\(([^)#\s]+)", file.read())
            broken += [(name, link) for link in links
                       if not link.startswith("http") and not os.path.exists(os.path.join(folder, link))]
    assert broken == []
