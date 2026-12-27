"""
MIN-RTS JS engine bridge.
Plays whole games on a MIN-RTS server (server_cli.js), controlling all their External
players at the same time. Each player has its own seat and its own connection, exactly
as if it were somebody else: the training goes through the same door as everybody.

All coordinates in messages are in player-local frames, and each player receives only
what it can see.

Typical usage for self-play:

    engine = JSGameEngine(
        players=[{"name":"P1","type":"External"}, {"name":"P2","type":"External"}],
        map_config={"length":9, "shape":"Hexagon", "degreesOfFreedom":"hexagonal"},
        resource_pattern="Kaleido", seed=42, record_file="game.jsonl",
    )
    game_inits = engine.game_inits  # dict: player_id → GameInit dict
    # Loop until game over:
    commands = {p1_id: [...], p2_id: [...]}
    round_results = engine.step(commands)  # dict: player_id → RoundResult dict
    if engine.is_over:
        winner = engine.winner_player_id
    engine.close()

By default, the games are played on a private server that is started when needed and that
is shared by all the games of this program. Use server="host:port" to play on another one:
its host must have chosen customGames=true.
"""

import atexit
import os
import re
import shutil
import subprocess
import tempfile
import threading
from typing import Optional

from .connection import ConnectionLost, Seat

_REPOSITORY = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# Names used by the options of the server (see gameSettings.js)
_DEGREES_OF_FREEDOM = {"triangular": "Three", "tetragonal": "Four",
                       "pentagonal": "Five", "hexagonal": "Six"}


class JSGameEngineError(Exception):
    pass


class LocalServer:
    """A private server, running in Node.js on this computer."""

    _servers: dict = {}  # map: scripts_dir → LocalServer

    @classmethod
    def get(cls, scripts_dir: str) -> "LocalServer":
        """Get the server that runs some scripts. It is started the first time only."""
        server = cls._servers.get(scripts_dir)
        if server is None or server.process.poll() is not None:
            server = cls._servers[scripts_dir] = LocalServer(scripts_dir)
        return server

    def __init__(self, scripts_dir: str):
        script = os.path.join(scripts_dir, "server_cli.js")
        if not os.path.isfile(script):
            raise JSGameEngineError(f"server_cli.js not found at {script}")
        self.recordings = tempfile.mkdtemp(prefix="minrts-")
        self.process = subprocess.Popen(
            ["node", script, "port=0", "customGames=true", f"recordings={self.recordings}"],
            stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
            text=True)
        atexit.register(self.stop)
        first_line = self.process.stdout.readline()
        match = re.search(r"http://(\S+?)/", first_line)
        if not match:
            details = first_line + self.process.stdout.read()
            raise JSGameEngineError(f"The server did not start:\n{details}")
        self.address = match.group(1)

        # The server describes what happens: nobody reads it, but it must not fill the pipe
        threading.Thread(target=self._discard_output, daemon=True).start()

    def _discard_output(self):
        for _ in self.process.stdout:
            pass

    def stop(self):
        self.process.terminate()
        self.process.wait()
        shutil.rmtree(self.recordings, ignore_errors=True)


class JSGameEngine:
    """A game on a server, where this program controls all the External players."""

    def __init__(self,
                 players: list,
                 map_config: dict = None,
                 resource_pattern: str = "Kaleido",
                 seed: Optional[int] = None,
                 cheats: dict = None,
                 record_file: Optional[str] = None,
                 scripts_dir: Optional[str] = None,
                 server: Optional[str] = None):
        """Start a game and take the seats of all the External players.

        Args:
            players: list of {"name": str, "type": "External"|"Aggressive"|...}.
                     Players of type External receive their commands via step().
            map_config: {"length":int, "shape":"Hexagon", "degreesOfFreedom":"hexagonal"}
            resource_pattern: "Kaleido" (default) | "Snowflake" | "Empty" | "Casual" | "Uniform"
            seed: int for reproducibility (random by default)
            cheats: dict of cheat flags
            record_file: if provided, the recording of the game is available here after
                         close(). For the private server only: the others keep their files
            scripts_dir: directory containing server_cli.js (this repository by default)
            server: address of a running server, instead of the private one
        """
        if record_file and server:
            raise JSGameEngineError("A remote server keeps its recordings: record_file is not available")
        map_config = map_config or {}
        degrees_of_freedom = map_config.get("degreesOfFreedom", "hexagonal")
        settings = {
            "players": ",".join(p["type"] for p in players),
            "names": ",".join(p.get("name", "") for p in players),
            "length": str(map_config.get("length", 9)),
            "shape": map_config.get("shape", "Hexagon"),
            "dof": _DEGREES_OF_FREEDOM[degrees_of_freedom],
            "pattern": resource_pattern,
            "unknownHoles": "false",
            "seed": "" if seed is None else str(seed),
            "cheats": ",".join(name for name, is_on in (cheats or {}).items() if is_on),
            "record": "true" if record_file else "false",
        }

        self._server = None if server else LocalServer.get(os.path.abspath(scripts_dir or _REPOSITORY))
        address = server or self._server.address
        self._record_file = record_file
        self._seats: list = []
        self.is_over = False
        self.winner_player_id: Optional[str] = None
        self.final_stats: dict = {}

        # The first player starts the game, then the others join it
        try:
            for player in players:
                if player["type"] != "External":
                    continue
                if not self._seats:
                    self._seats.append(Seat(address, settings=settings))
                else:
                    self._seats.append(Seat(address, game_id=self._seats[0].game_id))
        except (ConnectionLost, OSError) as error:
            self.close()
            raise JSGameEngineError(str(error)) from error
        if not self._seats:
            raise JSGameEngineError("There is no External player to control")
        self.game_inits: dict = {seat.player_id: seat.game_init for seat in self._seats}

    def step(self, commands_per_player: dict) -> dict:
        """Submit the commands of all the External players, and advance one round.

        Args:
            commands_per_player: {player_id: [command_dict, ...]}.
                Each command is {"unitId":str, "commandType":"Move"|"Hold"|"March",
                                 "targetX":int, "targetY":int} (local coords).

        Returns:
            {player_id: RoundResult dict} for each External player. A defeated player
            does not receive anything else, so its last RoundResult is repeated.
            When the game is over for all of them, is_over, winner_player_id and
            final_stats are set.
        """
        if self.is_over:
            raise JSGameEngineError("Game is already over")
        active_seats = [seat for seat in self._seats if seat.game_over is None]
        try:
            for seat in active_seats:
                seat.submit(commands_per_player.get(seat.player_id, []))
            for seat in active_seats:
                seat.wait_round()
        except ConnectionLost as error:
            raise JSGameEngineError(str(error)) from error

        for seat in active_seats:
            if seat.game_over:
                self.final_stats[seat.player_id] = seat.game_over["finalStats"]
                if seat.game_over["result"] == "Victory":
                    self.winner_player_id = seat.player_id
        self.is_over = all(seat.game_over for seat in self._seats)
        return {seat.player_id: seat.state for seat in self._seats}

    def close(self):
        """Leave the game. The server erases it, because nobody else can play it."""
        for seat in self._seats:
            seat.close()
        if self._record_file and self._seats:
            file_name = f"minrts-{self._seats[0].game_id}.jsonl"
            shutil.move(os.path.join(self._server.recordings, file_name), self._record_file)
        self._record_file = None

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        self.close()
