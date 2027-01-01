"""What the tests share: the Node.js that runs the JS side."""

import os
import re
import shutil
import subprocess

import pytest

from minrts import REPOSITORY
from minrts.modules import copy_modules


@pytest.fixture
def node():
    """The command that runs Node.js. Without it, the test is skipped."""
    command = os.environ.get("MINRTS_NODE", "node")
    if not shutil.which(command):
        pytest.skip("Node.js is not installed")
    return command


@pytest.fixture
def start_server(node):
    """A function that starts a server with some options, and returns its address."""
    processes = []

    def start(*options: str) -> str:
        process = subprocess.Popen(
            [node, os.path.join(REPOSITORY, "server_cli.js"), "port=0", *options],
            stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, text=True)
        processes.append(process)
        address = next(filter(None, (re.search(r"http://(\S+?)/", line) for line in process.stdout)), None)
        assert address, "the server did not start"
        return address.group(1)

    yield start
    for process in processes:
        process.stdout.close()
        process.terminate()
        process.wait()


@pytest.fixture
def write_module(tmp_path):
    """A function that writes the file of a module into a temporary folder of modules, next to a
    copy of the standard one. It returns the options that choose the folder and the module."""
    copy_modules(os.path.join(REPOSITORY, "modules"), str(tmp_path / "modules"))

    def write(name: str, text: str) -> dict:
        file = tmp_path / "modules" / name / "module.js"
        file.parent.mkdir(exist_ok=True)
        file.write_text(text, encoding="utf-8")
        return {"modules": str(tmp_path / "modules"), "module": name}

    return write


NOBODY_MOVES = """GameModule.define( "still", function() { return { base: "standard", getRules: function() { return [
    new Sight( "Two steps", () => 2 ),
    new Rule( "Nobody moves", function( round ) {
        for ( let id in round.intents ) round.intents[ id ].deniedBy( Intent.DenyReason.MovementBlock );
    } )
]; } }; } );"""
