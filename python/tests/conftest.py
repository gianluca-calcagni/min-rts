"""What the tests share: the Node.js that runs the JS side."""

import os
import re
import shutil
import subprocess

import pytest

from minrts import REPOSITORY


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
