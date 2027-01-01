"""Tests for the folder of the modules: each one is complete, and its games are where they should be."""

import json
import os
import re
import urllib.error
import urllib.request

import pytest

from minrts.connection import Connection, Seat
from minrts.modules import MODULES

from .conftest import NOBODY_MOVES

_NAMES = [folder.name for folder in os.scandir(MODULES) if folder.is_dir()]
_SECTIONS = ["Rules", "Options", "Rewards", "Experiments", "Trained model", "Games to watch"]  # see docs/MODULES.md


def _read(*path: str) -> str:
    with open(os.path.join(MODULES, *path), encoding="utf-8") as file:
        return file.read()


def test_the_pages_know_all_the_modules():
    """The programs look into the folder, while the pages read a list: they must agree."""
    listed = re.findall(r'"([\w-]+)"', _read("modules.js").split("moduleNames =")[1])
    assert sorted(listed) == sorted(_NAMES)


@pytest.mark.parametrize("name", _NAMES)
def test_each_module_is_described_in_the_same_way(name):
    sections = re.findall(r"^## (.+)$", _read(name, "README.md"), re.MULTILINE)
    assert [section for section in sections if section in _SECTIONS] == _SECTIONS


@pytest.mark.parametrize("name", _NAMES)
def test_the_games_to_watch_exist_and_are_described(name):
    readme = _read(name, "README.md")
    for file_name in re.findall(r'file: "recordings/([^"]+)"', _read(name, "module.js")):
        assert json.loads(_read(name, "recordings", file_name).split("\n")[0])["type"] == "header"
        assert f"`{file_name}`" in readme


@pytest.mark.parametrize("name", _NAMES)
def test_each_experiment_is_described(name):
    """Each one is in the list of all the experiments, and in the README of its module."""
    folder = os.path.join(MODULES, name, "experiments")
    with open(os.path.join(MODULES, "..", "docs", "EXPERIMENTS.md"), encoding="utf-8") as file:
        story = file.read()
    for experiment in os.scandir(folder):
        if experiment.is_dir():
            assert f"](../modules/{name}/experiments/{experiment.name}/README.md)" in story
            assert f"](experiments/{experiment.name}/README.md)" in _read(name, "README.md")


def test_games_are_recorded_in_their_module(start_server, write_module):
    """Nobody can download them, because they show everything and they may still be in progress."""
    options = write_module("still", NOBODY_MOVES)
    address = start_server("players=External,Passive", "length=3", "record=true",
                           *(f"{name}={value}" for name, value in options.items()))
    seat = Seat(address)
    seat.submit([])
    seat.wait_round()
    files = os.listdir(os.path.join(options["modules"], "still", "recordings"))
    assert files == [f"minrts-{seat.game_id}.jsonl"]
    for file_name in (files[0], files[0].upper().replace(".JSONL", ".jsonl")):
        with pytest.raises(urllib.error.HTTPError):
            urllib.request.urlopen(f"http://{address}/modules/still/recordings/{file_name}")

    def ask_recording() -> dict:
        connection = Connection(address)
        connection.send({"type": "GetRecording", "gameId": seat.game_id})
        answer = connection.receive()
        connection.close()
        return answer

    assert ask_recording()["type"] == "RecordingRefused", "the game is still in progress"
    seat.connection.send({"type": "Resign"})
    while seat.connection.receive()["type"] != "GameOver":
        pass
    assert json.loads(ask_recording()["text"].split("\n")[0])["type"] == "header"
    seat.close()
