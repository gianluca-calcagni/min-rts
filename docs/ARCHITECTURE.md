# ARCHITECTURE.md

## 1. Architecture Overview

### Client/server separation

MIN-RTS uses a strict client/server separation. The **server** runs the engine and hosts any number of games: it is the authority, so its host decides all the options. The **clients** are the players: people with a browser (`index.html`), trained AIs, and training programs. All of them connect in the same way, they receive only what they are allowed to know, and they send only commands. The client in the browser does not even load the engine.

The same server runs in two places:

- **In a tab** (`server_cli.html`), for local play. Nothing to install, and no network involved. A tab cannot accept connections from the network, so only the other tabs of the same browser can use it.
- **In Node.js** (`server_cli.js`), for the other computers and for the other programs. It also gives the files of the game to the browsers.

Only the edges are different: how the players connect, where the recordings go, and how the host sees the terminal. The rest is shared: `GameServer`, `ServerController`, `GameSettings`, `ServerTerminal`.

The messages travel through a **connection** (`connection.js`). All the connections work in the same way, so nothing else depends on where the server is:

- `LocalConnection`: a conversation between two tabs of the same browser, through a `BroadcastChannel`. It works on `file://` too. The client knocks at a channel known by everybody (the lobby), then the conversation continues on a channel of its own. When a tab is closed, the other end is told.
- `RemoteConnection`: a conversation through a WebSocket, where each message is a JSON text. The browser uses its own `WebSocket`, Node.js uses `ServerWebSocket` (`webSocketServer.js`), and Python uses `Connection` (`python/minrts/connection.py`).

### Life of a game

1. The client asks for a seat with `JoinGame`. Without any ID, it joins a game that is waiting for a player of its type; if there is none, the server starts a new game with its current options. The host can also prepare a game in advance (command `new`).
2. Each remote player (types `Human` and `External`) has its own **seat**. The server chooses the ID of the game and a secret key for each seat. The client keeps the key, and uses it to take the same seat again. When a game has one seat only, its ID is enough: it can be resumed from anywhere, and the last client wins.
3. A round is played when all the remote players that are still in the game have sent their commands. Until then, those that are ready receive `Waiting`.
4. If a player leaves, the game is paused until that player comes back, for example after refreshing the page. The host can free the seat for somebody else (command `kick`).
5. A computer player can take the place of a remote one, from any round until the end of the game: when the player resigns (`Resign`), when it keeps the others waiting for longer than `maxWait` minutes, or when the host says so (command `replace`). The seat disappears, and the player becomes a `Bot` with the type given by `substitute`. The time is measured from the first commands received for the current round, so it does not matter whether the late player is connected or not, and nobody is replaced when nobody is waiting. After a few seconds, the late players receive a `Reminder`.
6. The games live in the memory of the server only. Closing it erases them all. The command `end` erases one of them, and the games that nobody has played for `keepHours` are erased when a new one starts.

The browser client writes `server` and `gameId` in its URL, so that refreshing the page goes straight to the same game. It keeps in the session storage of its tab only what the server cannot give back: the key of the seat, the standing orders, and the ghosts of the neutral units (`PlayerMemory`). When a game is resumed from another tab, all the units are on hold.

With the option `customGames`, a client can ask for a new game with its own options. Such a game is private, since the others need its ID to join, and it is erased as soon as all its players have left. This is how the training works.

### Class locations

The list of all the files, Python included, is in "File structure" in README.md. The folders follow the same boundary as the messages: `src/client/` for the pages of the player, `src/server/` for the servers, `src/shared/` for both. The names of the files are unique, so these documents mention them without their folder.

**utils.js — Shared (loaded by both client and server)**
| Class / Function | Responsibility |
|---|---|
| `Compass` | Sextant math, rotation matrices, coordinate transforms |
| `MapShape` | Map shape enum (`Hexagon`, `Rhombus`, `Square`, and `MirroredHexagon` for the players with a mirrored view) |
| `MapDegreesOfFreedom` | Degrees of freedom enum (`Three`, `Four`, `Five`, `Six`) |
| `mathMod`, `isHole`, `getCanonicalCoords`, `isValidCanonicalPosition`, `getDistance` | Shared map math |
| `globalToLocal`, `localToGlobal`, `globalToLocalDirection`, `getLocalShape`, `rotateDirection`, `mirrorDirection` | Coordinate translation between global and per-player local frames |
| `Faction`, `swapFactionForRecipient` | Owner of a unit as seen by each player |
| `GameEvent` | Decides what happened to each unit during a round, and which events each player is allowed to know |
| `unitEmojis` | Pool of the emoticons that identify the units |
| `generateUUID` | Random ID for games, seats and connections |
| `getSearch` | Query string of a URL |
| `SeededRandom` | xoshiro128\*\* PRNG. `Game` owns one instance for the setup of the game, and each `Bot` owns another one. Enables reproducible games |

**hexBoard.js — Shared (loaded by game client and replay viewer)**
| Class / Constant | Responsibility |
|---|---|
| `Position` | A position on the hex board grid — maps axial coordinates to canonical cell IDs and position types |
| `Board` | Hex board layout: dimensions, row geometry, internal/external/border classification |
| `StepDirection` | Direction enum (north, north-east, east, etc.) |
| `directionIncrements` | Axial coordinate offsets for each direction |
| `getUpdatedGhosts`, `renderGhost` | Neutral units remembered by the player, and units shown in the fog |
| `createBoardElement` | Elements of an empty board, for both the game and the replay viewer |
| `getSpottedUnitIds` | Enemies that have just come into sight |
| `playAnimation`, `playEventAnimation`, `playContestedAnimation`, `playSpottedAnimation`, `setFactionClass`, `setArrow`, `setOutcome`, … | Rendering helpers |

**connection.js — Shared (loaded by the client, the replay viewer, and the server)**
| Class | Responsibility |
|---|---|
| `LocalConnection` | One end of a conversation between two tabs of the same browser |
| `LocalListener` | Accepts the conversations with the other tabs, on behalf of the server |
| `RemoteConnection` | One end of a conversation through a WebSocket |

**domain.js — Server domain model (loaded by the server only)**
| Class | Responsibility |
|---|---|
| `Game` | Top-level game state: players, map, rounds, win/loss conditions |
| `Map` | Grid topology, cell lookup, canonical coordinate wrapping, starting positions |
| `Cell` | Single grid cell: coordinates, occupancy, adjacency, hole status, visiting history |
| `Unit` | Single unit: owner, position and current intent. It does not remember its past |
| `Round` | One tick of game time: collects intents, resolves conflicts, produces outcomes and conversions. Only the last completed round is kept, as `Game.lastRound` |
| `Intent` | Server's internal representation of a unit's action for one round, plus its outcome |
| `Step` | The next cell of an intent, and its direction |
| `Rule` | Evaluation criteria and actions applied during conflict resolution (reserved — see open questions) |
| `Gamer` | Server-side representation of a participant (human, AI, or External) with their global state |

**bots.js, neuralNetwork.js — Computer players (loaded by the server, they depend on utils.js and trainedModel.js only)**
| Class | Responsibility |
|---|---|
| `Bot` | One computer player: receives its own `GameInit` and `RoundResult` messages, and answers with commands |
| `NeuralNetwork` | Calculates the outputs of a trained model. It does not know anything about the game |

**serverSideController.js — Server controllers**
| Class / Function | Responsibility |
|---|---|
| `GameServer` | Hosts many games: it gives a seat to each client, and it routes each message to the right game |
| `HostedGame` | One game of the server, together with its seats |
| `Seat` | Place of one remote player in one game: its key, and the client that is taking it |
| `Client` | Whoever is connected to the server |
| `ServerController` | Message handler of one game: collects the commands, runs rounds, sends filtered results, writes the recording |

**gameSettings.js, serverTerminal.js — What the host can do**
| Class | Responsibility |
|---|---|
| `GameSettings` | A valid set of options. `GameSettings.Option` is the only place that defines them: names, defaults, valid values, and help. The fields of the page, the terminal, the URL and the arguments of the program all come from there |
| `ServerTerminal` | Commands of the host. It does not know where its output is shown |

**serverPage.js — Server in a tab**
| Class | Responsibility |
|---|---|
| `SettingsPanel`, `GamesPanel` | Fields of the options, and table of the games. They only execute commands of the terminal |
| `TabArchive` | Keeps the recordings in memory, and downloads each of them at the end of its game |

**server_cli.js, webSocketServer.js — Server in Node.js**
| Class | Responsibility |
|---|---|
| `FolderArchive` | Keeps the recordings in a folder, one file for each game |
| `FileRecorder` | Writes the recording of a game on disk, round after round |
| `ServerWebSocket` | One end of a WebSocket (RFC 6455), with the same interface as the `WebSocket` of the browsers |

For each game, the `ServerController`:
1. Receives `SubmitCommands` messages from clients
2. Converts commands into intents (via domain model)
3. Runs `Round.completeRound()` to resolve the tick
4. Filters the resulting state per player (fog of war, local coordinates)
5. Sends `RoundResult` messages back to each client

After each round, it also asks each `Bot` for the commands of the next one.

**clientSideController.js — Client code**
| Class | Responsibility |
|---|---|
| `Play` | Top-level client orchestrator: talks to the server, dispatches messages, drives rendering |
| `Piece` | Client-side representation of a visible unit: ID, position, faction, next step |
| `Command` | A player's instruction for one unit for one round, sent to the server |
| `Order` | A standing order for one unit (move, follow, or march), which may last for many rounds. Unknown to the server |
| `Pathfinder` | Decides the next step of all the units with a standing order, without letting them block each other. Only the cell of an enemy can be shared, to attack it together |
| `PlayerMemory` | Standing orders, ghosts, and key of the seat, kept in the session storage so that refreshing the page does not lose them |

**replayController.js — Replay viewer (loaded by replay.html only)**
| Class | Responsibility |
|---|---|
| `Recording` | A recorded game, as a sequence of states: the start of the game, then the end of each round |
| `ReplayViewer` | Shows any state of a recording, either as a whole or as seen by one player. It reconstructs what that player could see and remember |

### Message protocol

All communication between client and server passes through a defined set of message types. Messages are plain JS objects, serialized by the connection. All coordinates in server→client messages are in the player's **local** coordinate system.

#### Client → Server

**`JoinGame`** — sent once, to ask for a seat. The response is a `GameInit` with the current state (followed by `GameOver`, if the game is over for this player), or `JoinRefused`.

```
{
    type: "JoinGame",
    playerType: string,                   // "Human" (default) or "External"
    gameId: string (optional),            // ID of the game. Without it, the server finds a game or starts one
    name: string (optional),              // name chosen by the player, up to 30 characters. Only the host and the recordings show it
    seatKey: string (optional),           // key of the seat, received with a previous GameInit, to take the same seat again
    settings: object (optional)           // options of a new game, as a map from name to text: { players: "External,External", length: "7" }.
                                          // Only if the server has the option customGames. See gameSettings.js for the names
}
```

**`SubmitCommands`** — sent each round by each remote player, before the round resolves. The response is `Waiting`, unless all the players are ready. The units without a command hold.

```
{
    type: "SubmitCommands",
    roundNumber: number (optional),       // round that these commands are for: they are ignored if it is already over
    commands: [
        {
            unitId: string,               // ID of the unit this command applies to
            commandType: string,          // "Move", "Hold", or "March"
            targetX: number | null,       // target cell X (local coords); null for Hold/March
            targetY: number | null,       // target cell Y (local coords); null for Hold/March
            directionX: number | null,    // step increment X; used for March only
            directionY: number | null     // step increment Y; used for March only
        }
    ]
}
```

**`Resign`** — sent by a player that gives up. The response is `GameOver`. A computer player takes its place, and the others go on.

```
{
    type: "Resign"
}
```

The server never trusts a client: it knows the player from its seat, it ignores the commands for the units of somebody else, and it ignores any invalid value.

**`GetRecording`** — sent by the replay viewer, to watch a game that is over. No seat is needed: whoever knows the ID of the game can have its recording. The response is `Recording` or `RecordingRefused`.

```
{
    type: "GetRecording",
    gameId: string
}
```

#### Server → Client

**`GameInit`** — sent in response to `JoinGame`. It is sent again if the host changes the cheats: in such case, the commands sent for the current round are forgotten.

```
{
    type: "GameInit",
    gameId: string,                       // ID of the game, chosen by the server (UUID v4)
    playerId: string,                     // ID of this player, depending on its seat ("p1", "p2", …)
    seatKey: string,                      // secret that allows to take the same seat again
    mapConfig: {
        length: number,
        shape: string,
        diameter: number,
        degreesOfFreedom: string
    },
    holeCells: [ string ],                // IDs of the holes known by this player (local coords): all of them, unless unknownHoles is true
    cheats: { [cheatName: string]: boolean },
    speed: number | null,                 // milliseconds between two rounds, or null if the player decides
    isRecorded: boolean,                  // true if the server is recording this game, or if it has done it until the end
    initialState: RoundResult             // the initial visible state, without events. For a resumed game, it is the state of the last round
}
```

**`JoinRefused`** — sent in response to `JoinGame`, when there is no seat for this client.

```
{
    type: "JoinRefused",
    reason: string                        // e.g. "There is no room for you in this game"
}
```

**`Waiting`** — sent in response to `SubmitCommands`, when some other player is not ready yet. The `RoundResult` will follow, sooner or later.

```
{
    type: "Waiting",
    roundNumber: number
}
```

**`Reminder`** — sent to the players that have not sent their commands yet, when somebody else has been waiting for a few seconds. It is sent once for each round, and it needs no answer.

```
{
    type: "Reminder",
    roundNumber: number,
    maxWait: number | null                // minutes before a computer player takes the place of whoever is late, or null for no limit
}
```

**`RoundResult`** — sent after each round resolves. Contains only what this player is allowed to see.

```
{
    type: "RoundResult",
    roundNumber: number,                  // current round counter

    visibleCells: [ string ],             // IDs of all cells currently visible to this player
    visibleHoles: [ string ],             // IDs of all holes currently visible to this player. The client remembers them

    visitedCells: [ string ],             // IDs of all cells ever visited by this player
                                          // (cumulative; client can cache and only send new ones)

    visibleUnits: [
        {
            unitId: string,               // ID of the unit: a unique emoticon (e.g. "🚀"), also used as its label
            x: number,                    // cell X coordinate (local)
            y: number,                    // cell Y coordinate (local)
            isFriendly: boolean,          // true if owned by this player
            faction: string,              // owner as seen by this player (enum Faction in utils.js):
                                          // "self", "first-enemy", "second-enemy", or "neutral".
                                          // Computed by a per-recipient swap, so that every client
                                          // always sees its own pieces as "self". The stylesheet
                                          // decides the colours.
            currentIntentDirection:       // direction string (Step.Direction value) or null
                string | null,            // only populated with the ShowIntents cheat, since the queued
                                          // intents of the human player are known by the client only
        }
    ],

    events: [                             // what happened this round, as far as this player can know (see "Principled visibility")
        {
            eventType: string,            // see event types below
            unitId: string,               // which unit this event concerns
            fromX: number,               // cell the unit was in before the round
            fromY: number,
            toX: number,                  // cell the unit targeted
            toY: number,
            direction:                    // Step.Direction value for the intent. Null if the
                string | null,            // unit was converted by an attacker out of sight
            previousFaction:              // faction of the unit before its conversion, as seen
                string | null,            // by this player (for conversions only)
            newFaction:                   // faction of the unit after its conversion, as seen
                string | null,            // by this player (for conversions only)
            attackerUnitId:               // unit that caused the conversion, unless it is out of
                string | null             // sight (for conversions only)
        }
    ],

    playerStats: {
        playerUnitCount: number,          // units owned by THIS player right now. Authoritative
                                          // and training-ready: the Python RL code reads this
                                          // directly from the JSON. Counts of OTHER players'
                                          // units are never reported — they must be scouted.
        totalUnitCount: number,           // total units on the board. Invariant across the game
                                          // (conversions flip ownership but never change the
                                          // total), so this leaks no dynamic information about
                                          // opponents — it is effectively the initial game-
                                          // setup size.
        playerStatus: string              // Gamer.Status value ("Playing", "Defeated", "Victorious")
    }
}
```

**Event types** (the `eventType` field in events):

| Event type | Meaning |
|---|---|
| `"Moved"` | Unit moved to `(toX, toY)` — intent was granted, unit changed cells |
| `"Held"` | Unit held position — intent was granted, unit stayed |
| `"Defended"` | Unit defended a friendly unit from an attack — intent was granted, unit stayed |
| `"Captured"` | Unit converted another unit — intent was granted, unit stayed |
| `"Converted"` | Unit was converted to a new player — shows `previousFaction`, `newFaction` and `attackerUnitId`. Its `from`, `to` and `direction` are those of the attacker |
| `"DeniedLoop"` | Unit's intent was denied due to circular loop |
| `"DeniedBlock"` | Unit's intent was denied due to movement/conversion block |
| `"DeniedHole"` | Unit's intent was denied due to targeting a hole. It never happens in a game, because the step of an intent always goes to a cell that can be entered: it is only a safety check |

The rules behind each type, and what the player sees, are in `events.html`.

Events are calculated by `GameEvent.getEventsOfRound()` in `utils.js`, starting from recorded units and intents only. The server uses it for live games and `replayController.js` uses it for replays, so both always agree. The same applies to `GameEvent.getKnownEvents()`, which decides what each player is allowed to know.

**`GameOver`** — sent when the game ends for this player, right after the final `RoundResult`. The others may still be playing.

```
{
    type: "GameOver",
    playerId: string,                     // ID of this player
    result: string,                       // "Victory", "Defeat", or "Resignation"
    finalStats: {
        roundsPlayed: number,
        playerUnitCount: number,
        totalUnitCount: number
    }
}
```

**`Recording`** — sent in response to `GetRecording`.

```
{
    type: "Recording",
    gameId: string,
    text: string                          // content of the file, see "Recording Format"
}
```

**`RecordingRefused`** — sent in response to `GetRecording`, if there is no recording, or if somebody is still playing the game.

```
{
    type: "RecordingRefused",
    reason: string
}
```

#### Design notes

1. **Visibility filtering**: The server computes `Gamer.getVisibleCellsMap()` and includes only units on visible cells. The client never receives information about units in fog of war.

2. **Event vs state**: `visibleUnits` is the authoritative post-round state. `events` describe what happened during the round (for animations and feedback). The client could reconstruct the display from `visibleUnits` alone, but `events` provide the "what changed" context needed for CSS animations (movement slides, bumps against the next cell, conversion flashes).

3. **Intent direction**: The arrows on the friendly units come from the standing orders, which only the client knows. The queued intents of the enemies are hidden, unless the `ShowIntents` cheat is active. The direction of the last round, needed for the animations and for the signs of the outcomes, is carried in the `events` array's `direction` field.

4. **Contested cells**: When a unit is denied, the `events` entry carries `(toX, toY)` — the cell the unit tried to reach. The client can highlight it as contested.

5. **Cheats**: Cheats like `NoFogOfWar` and `ShowIntents` are applied server-side. With `NoFogOfWar`, all cells appear in `visibleCells` and all units in `visibleUnits`. With `ShowIntents`, enemy `currentIntentDirection` is populated instead of null. Cheats never help the computer players.

6. **Commands and intents**: The client sends `Command` objects (what the player wants). The server converts them to `Intent` objects (the domain's internal representation). The client never sees `Intent` directly — it sees the results in `events`.

### Principled visibility

What a player can see is decided by these principles, in this order:

1. **Sight**: a player sees all the units in the cells that are visible after the round, and the intents that those units have just played — either granted or denied, and even if their targets are out of sight. Queued intents are never shown.
2. **Fairness**: a player knows the reason why its own intents were denied. The event type tells it, and the units responsible for it are always in sight. The only exception is a conversion: a lost unit may be out of sight, together with its attacker. In that case the event is sent anyway.
3. **Zero-knowledge**: a player does not know anything else. In particular, there is no trace of the units that have left the sight, nor of the attackers out of sight.
4. **Deduction**: the client can show what the player could deduce. A unit converted out of sight cannot have moved, so it is shown as a ghost for one round, with its new faction.

The same principles apply to the holes when the option `unknownHoles` is active. A hole is in sight up to two steps away from a unit, unless it is behind another hole. The player remembers all the holes seen so far, and a hole never seen looks like any other cell in the fog. Any hole next to a unit is always known, so an unknown hole can never deny an intent.

As a quality-of-life feature, the client remembers the neutral units where they were seen the last time, and shows them as ghosts. They may not be there anymore. A ghost disappears as soon as its cell, or its unit, is in sight again.

The first three principles are enforced by the server through `GameEvent.getKnownEvents()`. The ghosts belong to the client only. The replay viewer applies the same rules when a player is selected.

### Coordinate translation

Each player has a coordinate frame defined by:
- **Origin**: their starting cell (maps to local `(0, 0)`)
- **Rotation**: an integer number of sextant rotations (0–5)
- **Mirror**: a boolean flip that swaps North and South. It is off by default: with the option `mirroredViews`, it is chosen randomly for each player by using the seed of the game

The server stores everything in global axial coordinates. When sending state to a client, the server translates global → local using the player's frame. When receiving commands from a client, the server translates local → global. The `Compass` utility (shared) provides the rotation math. The translation (origin offset) is trivial addition/subtraction.

This means:
- Two players looking at the same cell see different coordinate pairs
- An AI player cannot infer global positioning from its local coordinates
- The client never needs to know global coordinates exist

**Chirality**: all the players have the same one by default. The opposite edges of a hexagonal map are joined with a shift of one cell, always in the same sense of rotation. No arrangement of the edges avoids that, so a hexagonal map is different from its mirror image: a player with a mirrored view sees a map with the shape `MirroredHexagon`, where the edges are joined the other way round. Rhombic and square maps are identical to their mirror image. With `mirroredViews` each view is mirrored half of the times, so no player can learn a preference between left and right that works in every game.

Starting rotations: [0, 2, 4] for 3-player hexagon (120° apart), [0, 3] for 2-player rhombus (180° apart).

### AI players

The computer players run next to the server, but they are isolated from the domain model by the message boundary, like any other player. `ServerController` creates one `Bot` (`bots.js`) for each of them, and passes it the same `GameInit` and `RoundResult` messages that a client would get: filtered by the fog of war, in local coordinates. The bot answers with a list of commands, applied like the ones of a human player. Cheats never apply to bots.

A bot decides one round at a time. It only remembers the direction of its marching units. Although it knows what all its units see, each unit reacts to what it sees by itself. The passive players (neutral units included) have no bot, because the units without a command hold.

A bot of type `Trained` asks a neural network what to do: see "Trained players" in Section 5.

`bots.js` must never refer to the classes in `domain.js`.

### Remote players

The players of type `Human` and `External` are not played by the server: they connect to it. The two types follow the same rules and use the same messages. They are different only because the host can decide which seats are for people and which ones are for programs.

The server collects their commands in `pendingCommands` until everybody is ready, then it applies them all and plays the round. This preserves the simultaneous resolution, no matter how long each player takes to think.

---

## 2. Recording Format (NDJSON)

One JSON object per line. The file extension is `.jsonl`. Each line is independently parseable.

**Line 1 — Header:**
```json
{
  "type": "header",
  "version": 2,
  "gameId": "550e8400-e29b-41d4-a716-446655440000",
  "timestamp": "2025-07-15T14:30:00Z",
  "config": {
    "length": 9,
    "shape": "Hexagon",
    "degreesOfFreedom": "hexagonal",
    "resourcePattern": "Kaleido",
    "seed": 42,
    "unknownHoles": false
  },
  "players": [
    { "id": "p1", "name": "Myself", "type": "Human",      "originX": 5,  "originY": -3, "rotation": 0, "isMirrored": false },
    { "id": "p2", "name": "Enemy1", "type": "Aggressive", "originX": -2, "originY": 7,  "rotation": 2, "isMirrored": false },
    { "id": "p3", "name": "Enemy2", "type": "Fugitive",   "originX": -3, "originY": -4, "rotation": 4, "isMirrored": false },
    { "id": "p4", "name": "Resource","type": "Passive",   "originX": 0,  "originY": 0,  "rotation": 0, "isMirrored": false }
  ],
  "units": [
    { "id": "🚀", "x": 5, "y": -3, "playerId": "p1" },
    { "id": "🛸", "x": -2, "y": 7, "playerId": "p2" },
    { "id": "🔨", "x": 0, "y": 0, "playerId": "p4" }
  ],
  "holeCells": [
    [3, 2], [-2, 5], [-5, 3], [-3, -2], [2, -5], [5, -3]
  ]
}
```

All coordinates are **global** (server-side canonical). Player origins, rotations, and mirrors are included so that any player's local view can be reconstructed.

`holeCells` is the authoritative list of every hole on the map in global coordinates — DoF holes plus any pattern-specific extras (e.g. Kaleido's symmetric hole orbit). Pre-Kaleido recordings don't carry this field; `replayController.js` detects its absence and falls back to recomputing DoF holes from `isHole(x, y, dof)`, which is correct for all pre-Kaleido patterns.

**Lines 2+ — Round records:**
```json
{
  "type": "round",
  "n": 1,
  "units": [
    { "id": "🚀", "x": 6, "y": -3, "playerId": "p1" },
    { "id": "🛸", "x": -2, "y": 7, "playerId": "p2" },
    { "id": "🔨", "x": 0, "y": 0, "playerId": "p4" }
  ],
  "intents": [
    { "unitId": "🚀", "action": "Move", "fromX": 5, "fromY": -3, "toX": 6, "toY": -3, "direction": "east", "outcome": "Granted" },
    { "unitId": "🛸", "action": "Hold", "fromX": -2, "fromY": 7, "toX": -2, "toY": 7, "direction": "north", "outcome": "Granted" }
  ]
}
```

Each round includes a **complete unit snapshot** (all units, their current positions and ownership) plus the **intents with outcomes**. Complete snapshots enable random-access scrubbing in the replay viewer without sequential replay from round 0. At ~40 units and ~120 bytes per unit, a 1000-round game is approximately 400KB — negligible.

Denied intents also carry a `denyReason` (an `Intent.DenyReason` value). The field is optional: when it is missing, the replay shows a generic denial.

**Versions**: version 2 introduced `denyReason`, and removed the colours of the players. Recordings with an older version, or with no version (Python engine), are still supported. For any version, the replay viewer assigns the factions by the order of the players (the neutral player is always the last one).

The `intents` array records every intent for every unit (including AI and passive units). This is the action data needed for AI training: given the game state, what did each player choose, and what happened?

### Design for AI training

The recording format enables training data extraction by a simple script:

```
For each round N in the recording:
  For each player P:
    observation = filter units by P's visibility (reconstruct from unit positions + P's origin/rotation)
    action = P's intent from intents array
    outcome = intent outcome (Granted/Denied) + next round's state
    yield (observation, action, outcome)
```

No game engine needed. No browser needed. A Python script reading NDJSON lines can produce training datasets directly.

### Recording implementation notes

- The recording belongs to the server, and the host decides whether to record. `ServerController` writes each line to a **recorder**, an object with the methods `write( line )` and `close()`. The recorders come from an **archive**, which knows where the recordings are: `createRecorder( gameId )`, `getRecordings()`, `read( gameId, onRead )`. This is the only difference between the two servers.
- A recording shows everything, so `GameServer` gives it only when nobody can play that game anymore. The replay viewer receives it through the same connections as the game: a page cannot read the memory of another tab, nor the files on the disk.
- **In a tab** (`TabArchive`): a page cannot write to the filesystem, so the recording lives in its memory and it is downloaded when the game is over, or when the host ends it. Closing the page before that loses it.
- **In Node.js** (`FolderArchive`): each line is written on disk as soon as its round is resolved.
- The file is called `minrts-<gameId>.jsonl`.
- The header is written when the first round is played, because the players choose their names when they join. If a computer player replaces somebody later, the header still shows the original player.

---

## 3. Information Leakage Audit

A player can read all the messages of the server through the DevTools, even if the UI does not show them. Hence the messages must respect the principles in "Principled visibility" (Section 1).

**Not leaking (verified with simulated games):** events (units in sight, and units just lost by the player), attackers out of sight, `visitedCells` (filtered by player), `holeCells` and `visibleHoles` (with `unknownHoles`, only the holes that the player has seen), unit IDs (random emoticons, not sequential), enemy intent directions (gated behind the `ShowIntents` cheat), coordinates (all translated to local), owners of the units (only the faction is sent, and it is swapped for each recipient), names of the players, and the fact that a computer player has replaced somebody.

**Residual leaks:**

| Field | What it leaks | Severity |
|---|---|---|
| `GameInit.playerId` | The seat of the player itself (`p1`, `p2`, …), hence which seat each faction corresponds to. | None with one player, Low with many |
| `Waiting`, `Reminder` | At least one other remote player is still in the game. The messages do not tell which one, since that would reveal who has been defeated | None |
| `GameInit.initialState`, `RoundResult`: unit IDs | A unit keeps its emoticon forever, so it is recognised when it comes back in sight. This is intended: the emoticon is on the screen anyway. | None |
| `GameInit.mapConfig.degreesOfFreedom` | With `unknownHoles`, the position of the regular holes can be calculated from the degrees of freedom and from the first holes in sight. The symmetry of `Kaleido` gives similar hints. It is a deduction, not a leak: a careful player can do the same. | None |

---

## 4. Open Questions

**What about `Rule`?** The class exists but its evaluation functions are never called: `Round.completeRound()` does everything inline. Either `Round` will use `Rule` objects, so that the resolution of the conflicts becomes composable, or the class will be deleted. It stays for now, because the composable rules are in ROADMAP.md.

---

## 5. AI Training Architecture

This section describes the observation space, action space, reward, and the two training paths (Python engine and JS engine).

### Two engines, one agent

The project maintains two independent implementations of the game:

| Engine | Location | Status | Purpose |
|---|---|---|---|
| JS engine | `domain.js`, `serverSideController.js` | Canonical | Production game, replay target, ground truth |
| Python engine | `python/minrts/engine.py`, `coords.py` | Reference implementation | Fast iteration during training, direct PyTorch integration |

The same policy network can be trained against either engine:

- `python -m minrts.train_ppo` — trains using the Python engine (fast, in-process).
- `python -m minrts.train_ppo_js --scripts-dir /path/to/js/files` — trains using the JS engine, on a private `server_cli.js`.

The JS engine is canonical: any rule change must be made in `domain.js` first; the Python engine follows. `compare_engines.py` validates agreement between the two (see "Engine comparison" below).

### Policy architecture

Shared per-unit policy:

```
Input (140) → Linear(64) → ReLU → Linear(64) → ReLU → [Linear(7) policy head, Linear(1) value head]
```

~13K parameters. One forward pass per unit per round. All units (across all players, both teams in self-play) share the same weights.

### Observation space (140 dimensions)

For each unit, the observation is its local 2-hop hex neighborhood (19 cells) plus its previous action direction.

**Per cell (7 features):** one-hot cell content (empty / friendly unit / enemy unit / hole / fog) + binary friendly-intent-toward-cell + binary enemy-intent-toward-cell. `19 × 7 = 133`.

**Previous intent direction (7 features):** one-hot over `{hold, NE, E, SE, SW, W, NW}` (in the player's local frame). `+7 = 140`.

**Rotation to local frame.** Each player's observation is rotated into their local coordinate frame by shifting the ring-1 cell order by `player.rotation` positions and the ring-2 order by `player.rotation × 2`. This lets all players share one policy: what the policy learns as "move forward" always means "toward the center of the map" regardless of which corner the player started from. Missing this rotation caused the straight-line degenerate behavior observed during early training.

**Intent features use the previous round, not the current one.** The current round's intent map is half-built while observations are being gathered (order-dependent noise); using `game._previous_round.intents` gives a consistent, complete snapshot of what everyone chose last turn.

### Action space (7 actions)

- `0` = Hold (stay in place)
- `1`–`6` = move in a local-frame direction: local-NE, local-E, local-SE, local-SW, local-W, local-NW

`apply_action` (Python engine) and `action_to_command` (JS bridge) both translate these local-frame actions to the correct global adjacency via `(action - 1 + player.rotation) % 6`.

### Reward

The two training programs use different per-round shapings:

- `train_ppo.py` (Python engine): `shaping = change in #controlled_units − 0.01`. Each unit of the player that acted in that round gets all of it, because the units work as a team. What a player can collect in this way is limited by the units it captures, so the terminal bonus stays dominant.
- `train_ppo_js.py` (JS engine): `shaping = #controlled_units − 0.1 × round_counter`, which is the older formula. It is distributed equally across the player's units that acted in that round.

Terminal bonus: `+100` for win, `−100` for loss, `0` for draw (applied on the final step of the trajectory).

Rationale: the shaping term rewards unit accumulation and penalizes time-wasting, giving a dense signal that accelerates early learning. The large terminal bonus dominates once the agent learns to win, so the shaping becomes a local refinement on top of the real objective.

### Seeded PRNG

`SeededRandom` in `utils.js` implements xoshiro128\*\* (32-bit, ~20 lines). `Game` owns one instance; all game-logic randomness draws from it. Each `Bot` owns another instance, whose seed is drawn from the one of the game. `python/minrts/prng.py` is a port of it: the same seed gives the same numbers, hence the same map and the same starting units, in both engines. `tests.js` and `test_prng.py` check both generators against the same numbers, calculated with the reference code of the authors.

The seed is the option `seed` of the server. With the same seed and the same player types, games are bit-reproducible. This is a prerequisite for experiment reproducibility, for cross-engine comparison, and for CI regression tests.

### NDJSON recording format (shared)

Both engines produce the same NDJSON recording format (see Section 2), so both can be viewed in `replay.html`. The Python `recording.py` and the JS `buildHeaderRecord`/`buildRoundRecord` are kept schema-compatible by convention — any change to one must be mirrored in the other.

### Python↔JS bridge

The training plays on a server like everybody else. `JSGameEngine` (in `python/minrts/js_bridge.py`) plays whole games, and controls all their External players:

1. The first time, it starts a private `server_cli.js` with `customGames=true` on any port available. All the games of the same program share it. With the argument `server`, it uses another server instead.
2. For each game, it opens one connection for each External player. The first one asks for a new game with the given options, and the others join it by its ID.
3. On each `step()`, it sends one `SubmitCommands` for each player, then it reads one `RoundResult` for each player.
4. `close()` leaves the game, so the server erases it. If the game was recorded, its file is moved where the caller wants.

Each player receives only its own messages, through its own connection: there is no privileged access for the training.

**Performance:** the server is started once only. After that, a program that plays random moves reaches about 650 rounds per second on a map of length 9 (two players on the same computer).

### Trained players

A bot of type `Trained` plays with a trained model inside the server, in the tab of the browser as well as in Node.js, without Python, PyTorch or any library:

1. `export_model.py` reads a file `.pt` and writes `trainedModel.js`, with the weights of the layers that choose the action (about 70 KB). It is a script instead of a data file, because a page opened from the disk cannot load anything else.
2. `Bot.getObservation()` encodes what a unit knows, from the messages of the server.
3. `NeuralNetwork.getOutputs()` gives a score to each action.
4. The bot draws an action according to those scores, as during the training, with its own random generator. The same seed gives the same game.

The encoding must match `observation.py` exactly. The only difference is about the units that have just been captured: the Python engine also knows what they were trying to do before, while the messages tell only who captured them. To train with another encoding or another number of layers, change `observation.py`, `getObservation()` and `_LAYERS` in `export_model.py`: the network accepts layers of any size.

### Playing agent

`play.py` joins the games of a server as an External player, one game after the other. It follows either a trained model or random moves. It is the way to try a model before exporting it, and an example for any other program: the protocol is made of JSON texts over a WebSocket, so the language does not matter.

`server_cli.js` loads the scripts of the engine as a single function, because they are not modules: they share one scope, like the scripts of a page.

### Engine comparison

`compare_engines.py` runs the same game (same seed, same map, same player count) on both engines and compares unit positions and ownership round-by-round. The units receive the same random moves in both engines: they are sorted by position, because their IDs are different. All the rounds must be identical: any difference is a bug of the Python engine. The option `--pattern Kaleido` includes the holes.

### Known limitations

- **Dual-engine maintenance burden**: any rule change must be made in both engines or the Python engine must be deprecated.

---

## 6. Decisions Log

Only the decisions that still hold are listed here. Those marked with **(PO)** come from the product owner.

### Principles of the code

| Decision | Rationale |
|---|---|
| Algorithms are simple, with a name and known implementations **(PO)** | They do not need to be perfect. This applies to pathfinding too. |
| No external dependencies | No build, no framework, no library in the browser or in Node.js. It is the reason behind many of the choices below. |
| The pages are at the top of the project, the scripts are in folders | Whoever clones the project opens `index.html` and plays, and the addresses of the pages stay short. The folders show at a glance if a page loads something that it should not. |
| `Intent` is in `domain.js` | It is tightly coupled with `Round` (resolution) and `Step` (constructor). |
| The domain classes carry only what the rules need | A unit is its ID, owner, cell and current intent. The past is in `Game.lastRound` only, where `conversions` tells who converted each unit. The Python engine still guesses the intent of the attacker, but this affects its recordings only. |
| `GameEvent` is the only place that classifies events | Events are calculated from plain records (units before, units after, intents), so the server and the replay viewer share the same code, and old recordings still work. |
| `hexBoard.js` is shared by the game and by the replay viewer, `Play` is not | The first is pure geometry and rendering. `Play` is built around a single player who sends commands, while the replay viewer is read-only and it has many points of view. |
| The code refers to factions, and only the palette refers to colours **(PO)** | CSS must express semantics ("neutral unit", not "silver unit"). The names of the colours appear only in the `:root` block of `style.css`. |
| `assertAllData` is behind `Game.DEBUG` | It checks the whole state at each round, so it is off by default. |
| Event listeners are removed by an `AbortController` | Each `firstRender()` aborts the previous signal before attaching the listeners again, so there are no leaks. |

### Rules of the game

| Decision | Rationale |
|---|---|
| The neutral units are `Passive` | They are a fixed incentive that shapes the positioning. Neutral units that move randomly would add variance, without anything to learn from it. |
| `Kaleido` is the default pattern | It is `Snowflake` plus a randomly chosen cell, which becomes a hole and is reflected through the same 12-fold D6 symmetry (`getSnowflakeSymmetryCoords`). It gives a different terrain to each seed, without any change to the observations of the AI. It never touches a starting cell, nor the origin, and a breadth-first search checks that the map is still connected (`Map.areNonHoleCellsConnected`). After 30 failed attempts the pattern is a plain `Snowflake`. |
| Starting cells are never holes **(PO)** | With some combinations of map length and degrees of freedom, a starting position would be a hole. The starting positions stay the same, because moving them would become a complex math problem, and that cell becomes a normal one. Same rule in the Python engine. |
| `SeededRandom` is xoshiro128\*\* | Fast and good 32-bit generator, about 20 lines of plain JS. It is owned by `Game`, and it makes the games reproducible. |
| The units have no name, and their ID is an emoticon **(PO)** | Each emoticon of the pool `unitEmojis` is used once per game. Only the maps with more units than emoticons (length 20 or more) use them again, with a numeric suffix. In the recordings of the Python engine, whose units are called `u1`, `u2`, and so on, the replay viewer shows an emoticon anyway. |
| Game over stops the game for that player | The server ignores any command received after that. |

### What the players know

| Decision | Rationale |
|---|---|
| Principled visibility **(PO)** | See Section 1. Events about units that the player cannot see are not sent, except for the units that the player has just lost. Neutral units seen in the past are remembered as ghosts. |
| Queued enemy intents are never shown **(PO)** | In a per-player replay, the units of the other players have no arrows, like in the live game: the signs of the outcomes show the intents that were just resolved. The global view shows all the queued intents. |
| Each player has its own coordinates | `globalToLocal` and `localToGlobal` translate everything that travels, so that the starting cell is always (0,0). The rotations are [0,2,4] for the hexagon and [0,3] for the rhombus, i.e. 120° and 180° apart: the "forward" direction is the same for everybody. |
| The server sends the holes | The client cannot calculate them, because `isHole` depends on the global coordinates. |
| Factions are swapped for each recipient | Each client sees its own units as `self`, and it cannot tell which seat the others occupy. |
| Discoverable holes are an option, on by default **(PO)** | `unknownHoles` applies the principles of visibility to the holes. The server sends the holes in sight at each round, and each player remembers them. The engine does not change: the same seed gives the same game between bots, with or without the option. The Python training turns it off, because it reads the holes from `GameInit` once and it would miss the others. |
| Mirrored views are an option, off by default **(PO)** | They make left and right equivalent, but they are complex. The code stays, so that the decision can be revisited. The mirrors are drawn after the map and the units, hence the option does not change the map of a seed. |
| The names are not sent to the other players | They are known by the host and saved in the recordings. The factions already hide which seat each rival has, and the names would weaken that. |

### Orders and pathfinding

| Decision | Rationale |
|---|---|
| Standing orders live in the client **(PO)** | The server resolves single-round commands only, and any unit without a command holds. The class `Order` of the client remembers what each unit must reach, follow, or march towards, and sends the next step at each round. A captured unit inherits the order of its attacker. |
| Pathfinding is prioritized planning with a reservation table | A known and simple algorithm, the technique behind Cooperative A* (Silver, 2005), here with a look-ahead of one step: the units closer to their target choose first (then by unit ID) and reserve their next cell; the others take an equivalent free cell, or hold. Hence friendly units never block each other. It does not predict what the units of the other players will do. As a consequence, only one unit at a time steps into the same free cell, or defends the same friend. The bots do not use it. |
| Many units attack the same target together **(PO)** | The cell of an enemy or neutral unit does not need any reservation, neither for the units that chase it nor for the marching ones. A single attacker is stopped by any enemy that attacks it, even by its own target, while two of them are not. If the target moves away, the attackers block each other for one round. Measured at length 7 with a scripted player in place of the human, 100 games for each case: chasing in pairs, it wins 85% of the games instead of 27% against `Defensive`, 33% instead of 3% against `Aggressive`, and 11% instead of none against `Hunter`. |
| A unit goes around an attacker only if the route is just as short | It joins the attack when it can. Otherwise it steps into the attacker from behind, which defends it. Tried and rejected: always looking for another side of the target, even with a longer route. More units attack together, but nobody defends them, and the same scripted player wins less often. |
| No breadth-first search **(PO)** | It was wanted only if faster. Measured in Chrome at length 9: a textbook BFS is 3 to 26 times slower. An optimised one, which remembers the distances from each target, is faster with 15 units chasing or sharing a target, but about twice as slow with 3 units, and much slower in the first round. The current algorithm takes 5 to 25 microseconds per round. Known limitation: with many holes (`dof` equal to `Four` or `Three`), about 8% of the long journeys never arrive, because the unit goes back and forth in front of a hole. |
| The client waits for the result of a round before sending new commands | Each command is a step from the current position, so it makes no sense once the round is resolved. |

### Server and remote players

| Decision | Rationale |
|---|---|
| The server is the authority, and everybody connects to it **(PO)** | The host decides the options, and can change them at any time. People, trained AIs and training programs use the same protocol, so there is only one server, which runs either in a tab or in Node.js. |
| For local play, the server is a tab **(PO)** | Nothing to install, and no port to open. A `BroadcastChannel` was chosen because a tab cannot listen to the network, while any tab of the same site can find the server through it, even if it was opened later, and on `file://` too. A client that gets no answer for 10 seconds gives up. |
| Own implementation of WebSocket for Node.js | Node.js includes a WebSocket client but not a server. The part of the protocol that is needed takes less than 250 lines, and it does not change over time. |
| Human and External players are the same thing for the engine | Each remote player has a seat, and a round is played when everybody is ready. The server knows who a player is from its seat, never from what the client says. |
| The players decide the pace, not the server | `speed` is only a suggestion to the clients, which send their commands at that pace. A timer in the server would be unreliable, because browsers slow down the timers of the tabs in the background. |
| The game is paused while a player is away | Otherwise, an AI plays many rounds while its rival is refreshing the page. If the player never comes back, the host can give the seat to somebody else. |
| Whoever resigns or disappears is replaced by a computer player | It is the only solution that needs no new rule: the units keep an owner, the others go on as before, and they cannot tell the difference. The alternatives, such as turning the units into neutral ones or giving the victory to somebody, would change the balance of the game for an event that happens outside the map. |
| A late player is measured by the time that the others are waiting | A single rule covers whoever has left, whoever has never arrived, and whoever is connected but idle. By default there is no limit, because two friends may resume their game the day after. |

### Computer players

| Decision | Rationale |
|---|---|
| Bots are isolated by the message boundary **(PO)** | They receive the same messages as any other player, so they cannot see through the fog, nor the intents of the others, and the cheats do not help them. They run together with the server: a separate program for each bot would only add delays. When there are many equivalent choices, the first one in the local coordinates of the bot wins, so the result does not depend on its seat. |
| The trained models run in plain JavaScript | ONNX.js and tf.js are much larger than the game itself. The model has three small layers, so it needs only a few lines. Checked by replaying six games in Python: 9,391 observations are identical, and the outputs differ by less than 0.00001. A round takes less than 4 ms on a map of length 9. |
| A trained player draws its actions, instead of always choosing the best one | It was trained in that way. With the current model, always choosing the best action leaves more games unfinished after 200 rounds: out of 30 games each, it wins 23 times instead of 30 against `Passive`, and 9 times instead of 22 against `Fugitive`. On the other hand, it loses 25 times instead of 0 against `Defensive`. Neither way ever wins against `Hunter` and `Aggressive`. |

### Recordings and replays

| Decision | Rationale |
|---|---|
| Each line contains all the units | Any round can be shown without playing the previous ones. A game of 1000 rounds and 40 units takes about 400 KB. |
| The visibility is not recorded | The size of the file would be multiplied by the number of players. The replay viewer calculates it from the units and the holes. |
| A game can be watched only when it is over **(PO)** | A recording shows everything. |
| The replay viewer asks the server for the recordings | The alternatives were a link to a file, which does not work between two local tabs, or a different way for each server. With a message, the same code works everywhere, and the server can refuse to show a game that is not over. The ID of the game is enough to watch it: it is a random UUID, known by its players and by the host only. |

### Training

| Decision | Rationale |
|---|---|
| The Python engine is a reference implementation, not a fork | The JS engine is canonical. Python duplicates only what the training needs: conflict resolution, coordinates, fog of war, placement of the units. |
| All the units share one small policy | One network of about 13K parameters, for all the units and all the players. It can be trained without a GPU. |
| The recordings of both engines have the same format | If `replay.html` can show a recording, its format is correct. |
| `train_ppo_js.py` reuses the algorithm of `train_ppo.py` | Only the way of playing the games is different, hence the two engines can be compared. |
| `train_ppo_js.py` is evaluated against the players of the Python engine | They are much faster, and the policy transfers because the observations have the same format. |
| The two engines have the same random generator **(PO)** | The same seed gives the same map in both, so that `compare_engines.py` can compare whole games. |
