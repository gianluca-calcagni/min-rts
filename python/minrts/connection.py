"""
WebSocket client: how a Python program talks to a MIN-RTS server (server_cli.js).
It uses the standard library only. Each message is a JSON text (see docs/ARCHITECTURE.md).
"""

import base64
import json
import os
import socket
import ssl
import struct
from typing import Optional
from urllib.parse import urlsplit


class ConnectionLost(Exception):
    """The conversation with the server is over."""


class Connection:
    """A conversation with a server. Each player needs its own one."""

    _TEXT, _CLOSE, _PING, _PONG = 1, 8, 9, 10

    def __init__(self, address: str, timeout: float = 10):
        """Connect to an address such as "localhost:8080" or "wss://example.com"."""
        url = urlsplit(address if "://" in address else "ws://" + address)
        is_secure = url.scheme in ("wss", "https")
        port = url.port or (443 if is_secure else 80)
        self._socket = socket.create_connection((url.hostname, port), timeout=timeout)
        self._socket.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        if is_secure:
            self._socket = ssl.create_default_context().wrap_socket(
                self._socket, server_hostname=url.hostname)
        self._reader = self._socket.makefile("rb")

        key = base64.b64encode(os.urandom(16)).decode()
        request = (f"GET {url.path or '/'} HTTP/1.1\r\n"
                   f"Host: {url.hostname}:{port}\r\n"
                   "Upgrade: websocket\r\n"
                   "Connection: Upgrade\r\n"
                   f"Sec-WebSocket-Key: {key}\r\n"
                   "Sec-WebSocket-Version: 13\r\n\r\n")
        self._socket.sendall(request.encode())
        status = self._reader.readline().decode("latin-1").strip()
        while self._reader.readline() not in (b"\r\n", b""):
            pass  # the headers of the answer do not matter
        if " 101 " not in status + " ":
            self._socket.close()
            raise ConnectionLost(f"There is no MIN-RTS server at {address} ({status})")

        # The other players may need a long time to think
        self._socket.settimeout(None)

    def send(self, message: dict) -> None:
        """Send a message to the server."""
        self._send_frame(self._TEXT, json.dumps(message).encode())

    def receive(self) -> dict:
        """Wait for the next message of the server."""
        data = b""
        while True:
            is_last, opcode, payload = self._receive_frame()
            if opcode == self._PING:
                self._send_frame(self._PONG, payload)
            elif opcode == self._CLOSE:
                self._socket.close()
                reason = payload[2:].decode("utf-8", "replace")
                raise ConnectionLost(reason or "The server has closed the connection")
            elif opcode != self._PONG:
                data += payload
                if is_last:
                    return json.loads(data)

    def close(self) -> None:
        """Say goodbye to the server."""
        try:
            self._send_frame(self._CLOSE, struct.pack("!H", 1000))
        except (OSError, ConnectionLost):
            pass  # the server has already left
        self._reader.close()
        self._socket.close()

    def _send_frame(self, opcode: int, payload: bytes) -> None:
        length = len(payload)
        if length < 126:
            header = struct.pack("!BB", 0x80 | opcode, 0x80 | length)
        elif length < 65536:
            header = struct.pack("!BBH", 0x80 | opcode, 0x80 | 126, length)
        else:
            header = struct.pack("!BBQ", 0x80 | opcode, 0x80 | 127, length)
        mask = os.urandom(4)
        repeated_mask = (mask * (length // 4 + 1))[:length]
        masked = int.from_bytes(payload, "big") ^ int.from_bytes(repeated_mask, "big")
        try:
            self._socket.sendall(header + mask + masked.to_bytes(length, "big"))
        except OSError as error:
            raise ConnectionLost(str(error)) from error

    def _receive_frame(self):
        first, length = self._read(2)
        if length == 126:
            length, = struct.unpack("!H", self._read(2))
        elif length == 127:
            length, = struct.unpack("!Q", self._read(8))
        return bool(first & 0x80), first & 0x0F, self._read(length)

    def _read(self, length: int) -> bytes:
        try:
            data = self._reader.read(length)
        except OSError as error:
            raise ConnectionLost(str(error)) from error
        if len(data) < length:
            raise ConnectionLost("The connection with the server is lost")
        return data


class Seat:
    """The seat of one player in one game, through its own connection."""

    def __init__(self, address: str, game_id: Optional[str] = None,
                 settings: Optional[dict] = None, name: Optional[str] = None):
        """Join a game: a specific one, or a new one with the given settings,
        or whatever the server prefers."""
        self.connection = Connection(address)
        self.game_over: Optional[dict] = None   # GameOver message, once received
        self._last_commands: list = []
        request = {"type": "JoinGame", "playerType": "External"}
        if game_id:
            request["gameId"] = game_id
        if settings is not None:
            request["settings"] = settings
        if name:
            request["name"] = name
        self.connection.send(request)
        message = self.connection.receive()
        if message["type"] == "JoinRefused":
            self.connection.close()
            raise ConnectionLost(message["reason"])
        self.game_init = message
        self.state = message["initialState"]    # latest RoundResult
        self._check_game_over()

    @property
    def game_id(self) -> str:
        return self.game_init["gameId"]

    @property
    def player_id(self) -> str:
        return self.game_init["playerId"]

    def submit(self, commands: list) -> None:
        """Send the commands for the next round."""
        self._last_commands = commands
        self.connection.send({"type": "SubmitCommands",
                              "roundNumber": self.state["roundNumber"],
                              "commands": commands})

    def wait_round(self) -> dict:
        """Wait until all the players are ready, then get the RoundResult."""
        while True:
            message = self.connection.receive()
            if message["type"] == "GameInit":
                # The host has changed the cheats, and the server wants the commands again
                self.game_init = message
                self.state = message["initialState"]
                self.submit(self._last_commands)
            elif message["type"] == "RoundResult":
                self.state = message
                self._check_game_over()
                return message

    def close(self) -> None:
        self.connection.close()

    def _check_game_over(self) -> None:
        """The message GameOver always follows the last state of the player."""
        if self.state["playerStats"]["playerStatus"] != "Playing":
            self.game_over = self.connection.receive()
