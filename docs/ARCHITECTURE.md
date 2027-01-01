# ARCHITECTURE.md

## 1. Architecture Overview

### Client/server separation

MIN-RTS uses a strict client/server separation. The **server** runs the engine and hosts any number of games: it is the authority, so its host decides all the options. The **clients** are the players: people with a browser (`index.html`), trained AIs, and any other program. All of them connect in the same way, they receive only what they are allowed to know, and they send only commands. The client in the browser does not even load the engine. The only exception is the training of an AI, which plays many games at once without any connection: see "Batch of games" (Section 5).

The same server runs in two places:

- **In a tab** (`server_cli.html`), for local play. Nothing to install, and no network involved. A tab cannot accept connections from the network, so only the other tabs of the same browser can use it.
- **In Node.js** (`server_cli.js`), for the other computers and for the other programs. It also gives the files of the game to the browsers.

Only the edges are different: how the players connect, where the recordings go, and how the host sees the terminal. The rest is shared: `GameServer`, `ServerController`, `GameSettings`, `ServerTerminal`.

The messages travel through a **connection** (`connection.js`). All the connections work in the same way, so nothing else depends on where the server is:

- `LocalConnection`: a conversation between two tabs of the same browser, through a `BroadcastChannel`. It works on `file://` too. The client knocks at a channel known by everybody (the lobby), then the conversation continues on a channel of its own. When a tab is closed, the other end is told.
- `RemoteConnection`: a conversation through a WebSocket, where each message is a JSON text. The browser uses its own `WebSocket`, Node.js uses `ServerWebSocket` (`webSocketServer.js`), and Python uses `Connection` (`python/minrts/connection.py`).

### Core and modules

**(PO)** The rules are not a part of the engine. The **core** (`src/`) knows the map, the units, the rounds, the messages, the recordings and the pages. A **module** (`modules/<name>/`) is a version of the game: rules, options, properties of the units and of the players, rewards, looks, instructions, trained model, maps, recorded games, experiments. The default game is the module `standard`, and it has no privilege except for being the default. What a module can contain is in [MODULES.md](MODULES.md).

The module is one more option of the server, so whatever handles the options handles it too: the terminal, the page, the addresses, the private games, the laboratory, the training. The server is the only one that reads the modules (`GameModule`). It sends a description of the module to the players (`GameInit.module`), and it writes the same in the recordings. The pages wear it: title, stylesheets, link to the instructions.

### Life of a game

1. The client asks for a seat with `JoinGame`. Without any ID, it joins a game that is waiting for a player of its type; if there is none, the server starts a new game with its current options. The host can also prepare a game in advance (command `new`).
2. Each remote player (types `Human` and `External`) has its own **seat**. The server chooses the ID of the game and a secret key for each seat. The client keeps the key, and uses it to take the same seat again. When a game has one seat only, its ID is enough: it can be resumed from anywhere, and the last client wins.
3. A round is played when all the remote players that are still in the game have sent their commands. Until then, those that are ready receive `Waiting`.
4. If a player leaves, the game is paused until that player comes back, for example after refreshing the page. The host can free the seat for somebody else (command `kick`).
5. A computer player can take the place of a remote one, from any round until the end of the game: when the player resigns (`Resign`), when it keeps the others waiting for longer than `maxWait` minutes, or when the host says so (command `replace`). The seat disappears, and the player becomes a `Bot` with the type given by `substitute`. The time is measured from the first commands received for the current round, so it does not matter whether the late player is connected or not, and nobody is replaced when nobody is waiting. After a few seconds, the late players receive a `Reminder`.
6. The games live in the memory of the server only. Closing it erases them all. The command `end` erases one of them, and the games that nobody has played for `keepHours` are erased when a new one starts.

The browser client writes `server` and `gameId` in its URL, so that refreshing the page goes straight to the same game. It keeps in the session storage of its tab only what the server cannot give back: the key of the seat, the standing orders, and the ghosts of the neutral units (`PlayerMemory`). When a game is resumed from another tab, all the units are on hold.

With the option `customGames`, a client can ask for a new game with its own options. Such a game is private, since the others need its ID to join, and it is erased as soon as all its players have left.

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
| `lookAround` | Cells and holes that can be seen from a cell: how many steps away, and in which directions. The engine, the bots and the replay viewer share it |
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
| `Rule` | One of the rules that resolve the conflicts: see "Rules" (Section 4). They are listed by the modules |
| `Sight` | The rule that decides how far each unit can see, and in which directions. It is in the same list |
| `Gamer` | Server-side representation of a participant (human, AI, or External) with their global state |

**roundReview.js — Judgement of a round (loaded by the server only)**
| Class | Responsibility |
|---|---|
| `RoundReview` | Tells what has changed in a round: the captures, who was necessary for them, what each player has gained. The rewards of the modules are written in its terms |

**gameModule.js — Modules (loaded by the server only)**
| Class | Responsibility |
|---|---|
| `GameModule` | A valid module: rules, options, properties of the units and of the players, rewards, trained model. It never changes: when its file is edited, another one takes its place |

**bots.js, neuralNetwork.js — Computer players (loaded by the server, they depend on utils.js only: the trained model comes from the module)**
| Class | Responsibility |
|---|---|
| `Bot` | One computer player: receives its own `GameInit` and `RoundResult` messages, and answers with commands |
| `NeuralNetwork` | Calculates the outputs of a trained model. It does not know anything about the game |

**gameBatch.js — Games of a training (used in Node.js only)**
| Class | Responsibility |
|---|---|
| `GameBatch` | Plays many games at the same time, on behalf of one training program |
| `BatchPlayer` | One player of those games: it knows what its units see, and what their actions mean |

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
| `SettingsPanel`, `GamesPanel`, `ModulesPanel` | Fields of the options, table of the games, and list of the modules. They only execute commands of the terminal |
| `TabArchive` | Keeps the recordings in memory, and downloads each of them at the end of its game |

**server_cli.js, webSocketServer.js — Server in Node.js**
| Class | Responsibility |
|---|---|
| `ModuleArchive` | Keeps each recording in the folder of its module, one file for each game |
| `FileRecorder` | Writes the recording of a game on disk, round after round |
| `ServerWebSocket` | One end of a WebSocket (RFC 6455), with the same interface as the `WebSocket` of the browsers |

**lab.js, teams.js, laboratory.js, textReplay.js — Laboratory in Node.js**
| Class | Responsibility |
|---|---|
| `Team`, `teamPlans` | A scripted player whose units share what they see, and the plans that it can follow |
| `DesignedMap` | A map with a purpose, read from a drawing |
| `TacticFinder` | Finds the tactics that occur in a round, from what the recording says |
| `TextReplay` | Describes the rounds of a recording as text, and lists all its tactics |
| `FairnessCheck` | Plays the same game twice, the second time with a change that should not matter |
| `Laboratory` | Plays the games of the report, and describes them |

Its tests are in `tests.js`, like those of the engine. `nodeScripts.js` loads the scripts of the game for both programs, `lab.js` and `server_cli.js`.

For each game, the `ServerController`:
1. Receives `SubmitCommands` messages from clients
2. Converts commands into intents (via domain model)
3. Plays the round, by applying the rules of the game (see Section 4)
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
    module: Module,                       // the version of the game: see below
    isRecorded: boolean,                  // true if the server is recording this game, or if it has done it until the end
    initialState: RoundResult             // the initial visible state, without events. For a resumed game, it is the state of the last round
}
```

`Module` is what whoever is not the server must know about a module. The recordings contain it too:

```
{
    name: string,                         // name of its folder
    version: number,
    title: string,                        // for the page
    styles: [ string ],                   // paths of its stylesheets, from the folder modules/
    instructions: string | null,          // path of its instructions, from the folder modules/
    unitProperties: {                     // what the units have in this module
        [name: string]: { values: [ string ], isDirection: boolean | undefined }
    },
    playerProperties: {                   // what the players have in this module: always numbers
        [name: string]: { title: string, initial: number, levels: [ number ] }
    }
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
            properties: {                 // what the unit has in this module. Those without a value are missing.
                [name: string]: string    // The directions are local, like everything else
            },
            currentIntentDirection:       // direction string (Step.Direction value) or null
                string | null,            // only populated with the ShowIntents cheat, since the queued
                                          // intents of the human player are known by the client only
            sight: number,                // steps that the unit can see. Friendly units only
            sightDirections:              // directions where the unit looks, or null if it looks all around
                [ string ] | null,        // itself. Friendly units only
            revealedCells: [ string ]     // IDs of the cells that the unit knows without seeing them,
                                          // because somebody there has just stopped it. Friendly units only
        }
    ],

    events: [                             // what happened this round, as far as this player can know (see "Zero-knowledge with fairness")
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
                string | null             // sight (for conversions only). If they are many, it is one of them
        }
    ],

    playerStats: {
        properties: {                     // what this player has in this module, such as its energy.
            [name: string]: number        // What the others have is never reported either
        },
        ordersLimit: number | null,       // how many units can do something else than holding in the next
                                          // round, or null if the module does not limit them
        playerUnitCount: number,          // units owned by THIS player right now. Authoritative
                                          // and ready for any program, which can read it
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
| `"Withdrawn"` | Unit gave up its action because of a rule of the module, such as a unit that must turn before stepping. Nobody stopped it |
| `"Captured"` | Unit converted another unit — intent was granted, unit stayed |
| `"Converted"` | Unit was converted to a new player — shows `previousFaction`, `newFaction` and `attackerUnitId`. Its `from`, `to` and `direction` are those of the attacker |
| `"DeniedLoop"` | Unit's intent was denied due to circular loop |
| `"DeniedBlock"` | Unit's intent was denied due to movement/conversion block |
| `"DeniedHole"` | Unit's intent was denied due to targeting a hole. It never happens in a game, because the step of an intent always goes to a cell that can be entered: it is only a safety check |

The rules behind each type, and what the player sees, are in `modules/standard/events.html`.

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

### The any-order principle

All the units act at the same time, so nobody can have an advantage for going first. What happens in a round is decided by one principle:

> **Imagine the units acting in every possible order. A result happens only if enough orders lead to it, otherwise nothing changes.**

How many orders are enough is the only thing to choose, and there are two variants. The host decides with the option `majority`:

| Variant | Option | Enough means | A unit is captured if |
|---|---|---|---|
| **The majority** | `majority=true`, the default **(PO)** | more than half of the orders | its attackers are more than its defenders and the rival attackers together |
| **The unanimity** | `majority=false` | all the orders | nobody defends it, and nobody else attacks it |

In both of them nobody really goes first, so nobody gains from it. The principle is applied in a loop: each intent that is resolved can make some others certain, and the loop ends when all of them are resolved. It has these consequences:

1. **A free cell** is entered by the only unit that wants it. If they are two or more, nobody enters, even if they are friends.
2. **A cell about to be left** counts as free, because by then its unit has certainly gone.
3. **A circle** of units that step into each other is denied: each one would need another to go first.
4. **A unit** that stays in its cell can be captured by a player who is not its owner. A friend that steps into it is a defence, so it counts as somebody who wants it. This is the only consequence that depends on the variant: see the table above. When many units of the same player capture it, all of them are granted, because the result is the same.
5. **Nothing is decided too early**: whoever steps into a unit could be captured in the meanwhile, and its intent would vanish. The unit is decided only when it is known who is left.

Only one choice does not come from the principle: a unit that can leave always escapes from its attackers, because the moves are resolved before the captures.

#### The exact definition

**(PO)** Each wanted cell is a **contest**. Imagine its contestants acting in every possible order, first come, first served: each order gives one result. With the majority, the result of **more than half** of the orders happens. With the unanimity, the result of **all** of them. If there is none, nothing changes.

- **Contestants** are the units that want to step into the cell. A unit that just holds is not one.
- **A result** is who holds the cell. For a free cell it is a unit. For an occupied cell it is a player, because friends that attack together want the same thing.
- **The sequence**: circles first, each one as a single contest, then the free cells, then the occupied ones. An occupied cell waits until the fate of all its contestants is known.

There is always exactly one outcome. Each unit wants one cell only, so without the circles no contest waits for itself: each one is settled once, and the sequence among them does not matter. Two results cannot both have more than half of the orders, so the result of a contest is unique too. There is no need to try the orders, because each of the *n* contestants comes first in 1/*n* of them: a player with *k* contestants wins if *k* > *n* − *k* with the majority, and if *k* = *n* with the unanimity.

**Free cells and circles** are the same in both variants. A contestant for a free cell wins only if it is alone, because each of two contestants has exactly half of the orders. Turning a circle turns each result into another one equally likely, so none has more than half.

The results must be counted, not the intents: in a circle of three rivals each attack succeeds in 2/3 of the orders, but no order lets all of them succeed.

In one detail the rules are stricter than the definition: a defence that nobody needed is marked as denied, although its owner wins in all the orders. Nothing changes on the board.

This principle and the next one, "Zero-knowledge with fairness", are what makes the game fair: the first one decides what happens, the second one who knows it. The any-order principle is applied by the module `standard` (see "Rules", Section 4). The other modules can ignore it: the laboratory tells if the order of the units matters.

### Zero-knowledge with fairness

What a player knows is decided by one principle:

> **A player knows what its units can see, and what has stopped them. Nothing else.**

In detail:

1. **Sight**: a player sees all the units in the cells that are visible after the round, and the intents that those units have just played — either granted or denied, and even if their targets are out of sight. Queued intents are never shown. The only exception is a unit that has just been captured: it changes side and it forgets its past, so its own intent is not sent to anybody, and the one of its attacker takes its place.
2. **Fairness**: a player knows the reason why its own intents were denied. Even a blind unit sees, for one round, what it has hit or what has stopped it. If it is a unit, the player knows its ID, its position, its owner, and what it has just done. This is who can stop a unit:
    - whoever is in the targeted cell
    - if that cell is empty, all the others that wanted it
    - if the unit was attacking, the other players that wanted the same target.

    When a group stops a unit, all its members count, because any of them could have gone first: by the any-order principle, nobody is more responsible than the others.

    With a sight of two steps or more, all around the unit, they are always in sight. Otherwise, their cells are in `Unit.revealedCells`. Whoever wanted the same cell without any effect, because it was captured or because it was going around in a circle, stays unknown. The event of a lost unit is always sent too, even if the unit and its attacker are out of sight.
3. **Zero-knowledge**: a player does not know anything else. In particular, there is no trace of the units that have left the sight, nor of the attackers out of sight.
4. **Deduction**: the client can show what the player could deduce. A unit converted out of sight cannot have moved, so it is shown as a ghost for one round, with its new faction.

The same applies to the holes when the option `unknownHoles` is active. A hole is in sight as far as the unit can see, unless it is behind another hole. The player remembers all the holes seen so far, and a hole never seen looks like any other cell in the fog. Any hole next to a unit is always known, so an unknown hole can never deny an intent.

As a quality-of-life feature, the client remembers the neutral units where they were seen the last time, and shows them as ghosts. They may not be there anymore. A ghost disappears as soon as its cell, or its unit, is in sight again.

The first three points are enforced by the server through `GameEvent.getKnownEvents()`. The ghosts belong to the client only. The replay viewer applies the same rules when a player is selected.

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
    "carvings": 1,
    "seed": 42,
    "unknownHoles": false,
    "majority": true,
    "rules": "1751d094"
  },
  "module": { "name": "standard", "version": 1, "title": "MIN RTS", "styles": [], "instructions": "standard/instructions.html", "unitProperties": {}, "playerProperties": {} },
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

Each round includes a **complete unit snapshot** (all units, their current positions and ownership) plus the **intents with outcomes**. Complete snapshots enable random-access scrubbing in the replay viewer without sequential replay from round 0. With 40 units, each round takes about 7 KB: a game of 400 rounds is a file of less than 3 MB, which becomes 15 times smaller when compressed.

A unit can have four more fields. `properties` is what it has in this module, such as `{ "facing": "east" }` in global directions, and it is missing if there is nothing. `sight` is the number of steps that it sees, and it is missing if they are two. `sightDirections` is the list of the global directions where it looks, and it is missing if it looks all around itself. `revealedCells` is the list of the cells that it knows without seeing them, and it is missing if there are none. The older recordings have none of them, because the units had no properties and the sight was always two steps.

If the players have something in this module, both the header and each round have the field `playerProperties`, such as `{ "p1": { "energy": 2 }, … }`. In the header it is what they have at the start, and in a round what they have after it.

`config` contains the options of the module too, such as `majority`. `module` is described in "Message protocol". It is missing in the older recordings, which belong to the module `standard`. `rules` is the fingerprint of the module (see Section 4). If they change during the game, the first round that follows the new ones has the field `rules` too.

A captured unit has the intent of its attacker, always denied, together with its own one in the field `ownIntent` (all the fields of an intent, except for `unitId`). For example, a unit that was fleeing while its way out was closed has an `ownIntent` with the `denyReason` `MovementBlock`. The players never know it: neither during the game, nor in the replay from their point of view. In the replay of the whole map, it is the arrow of a unit that is about to be captured. The older recordings do not have this field.

Denied intents also carry a `denyReason` (an `Intent.DenyReason` value). The field is optional: when it is missing, the replay shows a generic denial.

**Versions**: version 2 introduced `denyReason`, and removed the colours of the players. Recordings with an older version, or with no version, are still supported. For any version, the replay viewer assigns the factions by the order of the players (the neutral player is always the last one).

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

- The recording belongs to the server, and the host decides whether to record. `ServerController` writes each line to a **recorder**, an object with the methods `write( line )` and `close()`. The recorders come from an **archive**, which knows where the recordings are: `createRecorder( gameId, moduleName )`, `getRecordings()`, `read( gameId, onRead )`. This is the only difference between the two servers.
- A recording shows everything, so `GameServer` gives it only when nobody can play that game anymore. The replay viewer receives it through the same connections as the game: a page cannot read the memory of another tab, nor the files on the disk.
- **In a tab** (`TabArchive`): a page cannot write to the filesystem, so the recording lives in its memory and it is downloaded when the game is over, or when the host ends it. Closing the page before that loses it.
- **In Node.js** (`ModuleArchive`): each line is written on disk as soon as its round is resolved, in the folder `recordings/` of the module.
- The file is called `minrts-<gameId>.jsonl`. The server of the pages never gives a file with such a name, because the game may still be in progress. The games to watch of a module have other names.
- The header is written when the first round is played, because the players choose their names when they join. If a computer player replaces somebody later, the header still shows the original player.

---

## 3. Information Leakage Audit

A player can read all the messages of the server through the DevTools, even if the UI does not show them. Hence the messages must respect "Zero-knowledge with fairness" (Section 1).

**Not leaking (verified with simulated games):** events (units in sight, and units just lost by the player), attackers out of sight, `visitedCells` (filtered by player), `holeCells` and `visibleHoles` (with `unknownHoles`, only the holes that the player has seen), unit IDs (random emoticons, not sequential), enemy intent directions (gated behind the `ShowIntents` cheat), coordinates (all translated to local), owners of the units (only the faction is sent, and it is swapped for each recipient), names of the players, and the fact that a computer player has replaced somebody.

**Residual leaks:**

| Field | What it leaks | Severity |
|---|---|---|
| `GameInit.playerId` | The seat of the player itself (`p1`, `p2`, …), hence which seat each faction corresponds to. | None with one player, Low with many |
| `Waiting`, `Reminder` | At least one other remote player is still in the game. The messages do not tell which one, since that would reveal who has been defeated | None |
| `GameInit.initialState`, `RoundResult`: unit IDs | A unit keeps its emoticon forever, so it is recognised when it comes back in sight. This is intended: the emoticon is on the screen anyway. | None |
| `GameInit.mapConfig.degreesOfFreedom` | With `unknownHoles`, the position of the regular holes can be calculated from the degrees of freedom and from the first holes in sight. The symmetry of `Kaleido` gives similar hints. It is a deduction, not a leak: a careful player can do the same. | None |

---

## 4. Rules

The rules belong to the modules (`GameModule.rules`), and nowhere else. Each `Rule` has a name and a function that receives the `Round`: it grants, denies or withdraws some of the pending intents, and it leaves the others to the next rules. `Round.completeRound( rules )` applies them in order. The rules can be tuned without changing them: each module has its own options, chosen by the host, and `Round.tuning` contains their values.

The list also contains exactly one `Sight`: a function that gets how many steps away a unit can see, from what the unit has just done. The server asks it once per round for each unit (`Unit.look()`), and everybody else receives the answer: the messages and the recordings carry the number of steps, so neither the bots, nor Python, nor the pages know the rule. A `Sight` can also have a second function, which tells if a unit looks towards an adjacent cell: in that case they carry the list of those directions too. `lookAround()` in `utils.js`, and `Observer` in Python, calculate the cells from these two values.

They can be replaced at any time, even during a game, since a round does not remember anything about the rules of the previous one:

1. `GameModule.read( text )` runs the text of a file `module.js`, which defines the module again. In a page, a normal `<script>` does the same. It is the text of a program, so only the host can choose it: no message can change the rules.
2. `GameModule.update()` creates all the modules in use again, together with those that start from them. Each one plays six small games with random orders and different options. If anything goes wrong, or if some intent is left undecided, nothing changes and the previous modules stay.
3. `GameServer.updateModules()` gives them to all the games, which follow them from their next round on. A game never moves from one module to another: it only follows its own one, if its rules have changed.

`server_cli.js` does it whenever a file changes (it looks twice per second), and it gives up after 5 seconds if the rules never end. A page can neither watch a file nor stop a script that never ends, so in the tab the host clicks on "Reload the rules" after each change.

The rules should be fair, but nothing forces them to be: the check above only looks for mistakes, while `FairnessCheck` tells if anybody has an advantage. It uses maps of the shape `Rhombus`, because a hexagon that crosses its own borders is different from its mirror image. How to write a rule is described in RULES_GUIDE.md.

`GameModule.fingerprint` is eight characters that depend on the code of the definition of the module, and of those it starts from. The recordings and the training write it down, together with the options of the rules, to tell which rules were followed.

---

## 5. AI Training Architecture

The engine is in JavaScript, and Python contains only the learning. There are two ways for a Python program to play:

| | Files | Purpose |
|---|---|---|
| **Seat** | `connection.py`, `observation.py`, `play.py` | One player in one game, with the same messages as anybody else |
| **Batch** | `gameBatch.js`, `game_batch.py` | Many games at the same time, for the training |

### Batch of games

A training needs millions of rounds, and the messages would take most of the time. With the option `training`, `server_cli.js` does not open any port: it plays many games with the program that has started it, through its standard input and output. The observations and the rewards are calculated in JavaScript, next to the engine, and only bytes travel.

`GameBatch` (`gameBatch.js`) controls all the players of type `External`. The other players, if any, are the usual computer players. When a game ends, another one starts in its place with the next seed. `GameBatch` (`game_batch.py`) shares the games among many processes, and joins their answers.

**Format.** The first line is a JSON text: `gamesNumber`, `playersNumber`, `observationSize`, `actionsNumber`, `maxRounds`, `reward` (its name), the options of the module such as `majority`, `module` (its description), `rules` (its fingerprint). Then, before each round, the server writes the following numbers (little-endian, without any separator), and it waits for one byte for each unit: its action.

| Numbers | Type | Content |
|---|---|---|
| 1 | `uint32` | N, the number of units that are waiting for an action |
| games × players | `uint16` | Units of each player at the end of the last round |
| N | `uint16` | Game of each unit |
| N | `uint16` | Index of each unit in its game. It never changes, not even when the unit is captured |
| N | `uint8` | Player of each unit |
| games × players | `uint8` | Result of each player: 0 playing, 1 victory, 2 defeat |
| games | `uint8` | Outcome of the last round: 0 the game goes on, 1 it was over, 2 it was stopped after `maxRounds` |
| N × `observationSize` | `uint8` | Observation of each unit |
| M | `float32` | Reward of each unit that has acted in the last round, in the same order as its actions. M is the number of those actions, so it is 0 the first time |

The counts, the results and the outcomes are about the round that has just been played, even if a new game has already taken the place of the old one. The units and the observations are about the next round. The rewards are about the units of the round before, because some of them may have changed owner, or their game may be over.

**Performance.** With three players on a map of length 9, random moves and one observation for each unit, an Apple M4 plays about 10,000 rounds per second with one process, and 23,000 with four. With two computer players out of three it plays about 2,000, because they receive real messages.

**Chosen positions.** With the option `positions`, the games start from the positions written in a file, to test a model on a precise situation, such as one unit against three hunters. Each line has the same format as the first line of a recording, but only these fields matter: `type` (`"header"`), `config` (`length`, `shape`, `degreesOfFreedom`), `units` (`x`, `y`, `playerId`, and optionally `properties`, in the order of their indexes), and `holeCells`. Without the latter, the holes depend on the degrees of freedom only. The players are `p1`, `p2` and so on, in the order of the option `players`, and the neutral player is the next one. The other lines are ignored, so a recording is a valid file too. The game with the seed N starts from the position number N modulo the number of positions, counting from 0. All the positions are checked before the first game (`Game.setPosition`).

**Reproducibility.** The same seed, options and actions always give the same games. During a training the rules never change: `train_ppo.py` follows its own copy of the modules.

### Policy architecture

Shared per-unit policy:

```
Input (140 or more) → Linear(128) → ReLU → Linear(128) → ReLU → [Linear(7) policy head, Linear(1) value head]
```

~36K parameters, or 51K in the module `facing`. One forward pass per unit per round. The hidden layers of older models may have another size: `ActorCritic.load()` and `NeuralNetwork` accept any. All the units of all the players share the same weights.

### Observation space (140 dimensions, plus the properties of the module)

For each unit, the observation is its local 2-hop hex neighborhood (19 cells), plus the direction of its previous step, plus the properties of the units and of the players if the module has any.

**Per cell (7 features):** one-hot cell content (empty / friendly unit / enemy unit / hole / fog) + binary friendly-intent-toward-cell + binary enemy-intent-toward-cell. `19 × 7 = 133`. Neutral units count as enemies. The cells that the unit cannot see are fog. With a sight longer than two steps, whatever is farther is ignored.

**Previous step (7 features):** one-hot over `{hold, NE, E, SE, SW, W, NW}`. `+7 = 140`. The units that have just been captured have the direction of their attacker.

**Properties of the units (one feature per value and per cell):** for each property of the module, one-hot over its values for the unit in each cell, itself included. All zeros if the unit is out of sight, or if the property has no value. The directions are local. In the module `facing` there are six directions: `19 × 6 = 114`, `140 + 114 = 254`. They come after all the other numbers, so a model of the module `standard` can play any other one: it reads the first 140 and it ignores the others. The training sends exactly what the module has.

**Properties of the player (one feature per level):** for each level of each property, 1 if the player has at least that much for each of its units, 0 otherwise. Every unit of the player receives the same numbers, which are the last ones. In the module `energy` there are four levels: `140 + 4 = 144`.

**Local frame.** The order of the cells and the directions follow the point of view of the player, with its rotation and its mirror. This lets all the players share one policy: what the policy learns as "move forward" always means "toward the center of the map", regardless of the corner where the player started from. Without it, the agents of an early training only marched in a straight line.

**The intents are those of the last round**, never those of the current one, which are still being collected while the units decide.

The same encoding is written three times, because it starts from different data: `BatchPlayer.observe()` from the engine, `Bot.getObservation()` and `observation.py` from the messages. A model only understands the encoding that it was trained with, so they must always agree: `tests.js` compares the first two, `test_observation.py` the first and the third.

### Action space (7 actions)

- `0` = Hold (stay in place)
- `1`–`6` = move in a local-frame direction: local-NE, local-E, local-SE, local-SW, local-W, local-NW

A unit that tries to enter a hole holds. On the contrary, the server would look for a way around the hole if it received a `Move` command towards it, so the programs that send messages must send a `Hold`.

### Reward

How much a unit earns in a round is decided by the module, with one of its rewards: see "Rewards" in [MODULES.md](MODULES.md). `GameBatch` calls it for each trained unit after each round, and it gives it a `RoundReview`. The training program receives only the numbers, so it knows neither the rules nor the reasons.

`RoundReview` compares the game with the notes taken before the round. To find out if a unit was necessary for a capture, it plays the round again without that unit, on a copy of the game: the idea is known as *difference rewards* (Wolpert and Tumer).

A game that is stopped after `maxRounds` has no result: the training assumes that its future was worth as much as its present, so that a model gains nothing by wasting time.

### Learning algorithm

Independent PPO (de Witt et al., 2020): each unit is an agent of its own, and all of them share the same network. `rollout.py` follows each unit from round to round and estimates its advantages with GAE (Schulman et al., 2015). The sequence of a unit ends when the game ends, or when the unit is captured: its next actions belong to another player. `train_ppo.py` improves the network with a few passes of small batches. Only one thread is used by the network: it is so small that many threads only wait for each other, especially if the computer is busy.

### Trained models

Each module has its own model for the players of type `Trained` (`ppo_model.pt`, and `model.js` for the game), or it uses the one of its base. The one of `standard` comes from [1. Baseline](../modules/standard/experiments/1-baseline/README.md), and all the next ones are compared with it. The results of all the trainings and of the tests, included those that failed, are in [EXPERIMENTS.md](EXPERIMENTS.md). This document describes only how the programs work.

### Recogniser

`recogniser.py` looks at a recorded game and guesses what comes next. It contains two networks that make the same guesses: who will own each unit after 8 and after 32 rounds, who will win, and the final share of the units.

| Network | What it knows | Structure |
|---|---|---|
| `BoardNetwork` | The whole map: units, owners, holes, and what each unit has just tried to do | Six layers, each one mixing a cell with those next to it (about 100K parameters) |
| `CountingNetwork` | How many units each player has, how many holes there are, and how big the map is | Two small layers |

What matters is the difference between the two. If the first one is more optimistic about a player, the reason is where the units are, not how many they are: it is called **advantage**. The **surprise** is how unlikely the real outcome was, compared with how uncertain the network was.

**Training** (`train_recogniser.py`): the model of the players plays against itself on seven kinds of maps, then the recogniser sees one state out of four. The players are shuffled and the map is rotated, so that nobody is special. Afterwards the recordings are erased.

The results are in [3. Recogniser](../modules/standard/experiments/3-recogniser/README.md).

### Seeded random numbers

`SeededRandom` in `utils.js` implements xoshiro128\*\* (32-bit, ~20 lines). `Game` owns one instance, and all the randomness of the game draws from it. Each `Bot` owns another instance, whose seed is drawn from the one of the game. `tests.js` checks it against the numbers calculated with the reference code of its authors.

The seed is the option `seed` of the server. The same seed and the same options always give the same map, units and opponents.

### Trained players

A bot of type `Trained` plays with a trained model inside the server, in the tab of the browser as well as in Node.js, without Python, PyTorch or any library:

1. `export_model.py` reads a file `.pt` and writes the file `model.js` of a module, with the weights of the layers that choose the action (about 190 KB). It is a script instead of a data file, because a page opened from the disk cannot load anything else.
2. `Bot.getObservation()` encodes what a unit knows, from the messages of the server.
3. `NeuralNetwork.getOutputs()` gives a score to each action.
4. The bot draws an action according to those scores, as during the training, with its own random generator. The same seed gives the same game.

To train with another number of layers, change `policy.py` and `_LAYERS` in `export_model.py`: the network accepts layers of any size.

### Playing agent

`play.py` joins the games of a server as an External player, one game after the other. It follows either a trained model or random moves. It is the way to try a model before exporting it, and an example for any other program: the protocol is made of JSON texts over a WebSocket, so the language does not matter.

`server_cli.js` loads the scripts of the engine as a single function, because they are not modules: they share one scope, like the scripts of a page.

---

## 6. Decisions Log

Only the decisions that still hold are listed here. Those marked with **(PO)** come from the product owner.

### Modules

| Decision | Rationale |
|---|---|
| Each version of the game is a module, the default one included **(PO)** | A new rule used to touch many files: the direction of the units needed a property, two options, a field in the messages and in the recordings, a cue on the board and new numbers for the models. Now all of it is in one folder, which can be added, compared, or removed. The default game is a module too: if it can be written in this way, then the others can. Checked on 16 configurations, with and without the directions: units, orders, observations and recordings are the same as before. |
| A module starts from another one | It writes only what is different, so a finding can be attributed to it. The laboratory compares the two by default. |
| The module is an option of the server | It is what the host already knows how to choose, in five different ways. A separate mechanism would have needed all of them again. |
| `index.html` and `replay.html` are not copied into each module | They only learn from the server, or from the recording, which module to show. With one copy for each module, any improvement would have to be repeated in all of them **(PO)**: the two pages must stay up to date together. |
| The core handles the properties of the units without knowing their meaning | A module declares the possible values, and the messages, the recordings, the pieces and the observations follow. The only special case is a direction, because each player sees it rotated. |
| The properties of the players are numbers, and only their owner knows them | A stash is a quantity, not a choice between some values. What a player has is not on the board, so by "Zero-knowledge with fairness" the others cannot see it. |
| A trained model receives levels for each unit, and not the number itself | The same energy is a lot for three units and nothing for thirty. All the other inputs are 0 or 1, so the networks and their training do not change. |
| In the module `energy`, without enough energy for all the orders nobody goes, and the energy is all spent | The any-order principle: in any order the energy is all spent, and in some of them each unit is left without it, so nothing is certain. More than half of the orders are not enough here, because three units with two points would all go. Choosing which ones go is a decision, so it belongs to the player. |
| In the module `energy`, only whoever chooses to hold gives energy **(PO)** | The energy must be valuable, and a bad choice must waste it. In the first version the units that had been stopped were resting, and they gave energy too: nobody had to choose anything. |
| In the module `energy`, the cap is an option, and it counts the units after the captures **(PO)** | Without a cap, two players can save thousands of points and never fight. The number of units is not an arbitrary limit: a player can never give more orders than that. It is off by default, so that the earlier experiments can be repeated, and because the only model that has learnt with it is weak. |
| The page puts all the pieces on hold after too many orders **(PO)** | Otherwise the same orders would waste the energy at each round. It belongs to the page, because the standing orders do: for the server each round is new, and for the trained players to hold is a choice. |
| The trained players are not helped with the limit of the orders, the scripted ones are | The scripted ones cannot learn, and without a limit they would stop at once. If the trained ones were helped, nobody would know whether they have learnt to choose. |
| The definition is a function that is called again at each change | The page and Node.js read the same file, without any import. Nothing is left of the previous version, so the rules can be edited during a game. |
| `modules/modules.js` repeats the names of the folders | A page opened from the disk cannot look into a folder. A test checks that the list is complete. |
| The rules and the rewards are tested in the folder of their module, the default one included | Whoever changes a rule finds its tests next to it, and `tests/tests.js` is about the core only. |
| The older experiments are not rewritten | They follow the code of that time, and rewriting them would add risks without any new finding: see [EXPERIMENTS.md](EXPERIMENTS.md). |
| Each experiment is in the folder of its module **(PO)** | Its question, its reward and its model make sense only with those rules. What the experiments mean together is in one document, because many findings come from comparing them. |
| The rewards are in the modules too **(PO)** | A rule often needs its own reward, and three experiments had to be patches. The engine knows who has captured whom. Python had to guess it from the observations, and sometimes it was wrong: see "How much to trust these results" in [EXPERIMENTS.md](EXPERIMENTS.md). |
| A module has many rewards, and the training chooses one | Two rewards can be compared with the same rules, and a module that starts from another one inherits them. |
| A reward is a function of one unit | It is the shortest thing to write, and each unit is an agent. The check of the modules calls all of them, so a mistake is found before a training. |

### Principles of the code

| Decision | Rationale |
|---|---|
| Algorithms are simple, with a name and known implementations **(PO)** | They do not need to be perfect. This applies to pathfinding too. |
| No external dependencies | No build, no framework, no library in the browser or in Node.js. It is the reason behind many of the choices below. |
| The pages are at the top of the project, the scripts are in folders | Whoever clones the project opens `index.html` and plays, and the addresses of the pages stay short. The folders show at a glance if a page loads something that it should not. |
| `Intent` is in `domain.js` | It is tightly coupled with `Round` (resolution) and `Step` (constructor). |
| The domain classes carry only what the rules need | A unit is its ID, owner, cell and current intent. The past is in `Game.lastRound` only, where `conversions` tells who converted each unit. |
| `GameEvent` is the only place that classifies events | Events are calculated from plain records (units before, units after, intents), so the server and the replay viewer share the same code, and old recordings still work. |
| `hexBoard.js` is shared by the game and by the replay viewer, `Play` is not | The first is pure geometry and rendering. `Play` is built around a single player who sends commands, while the replay viewer is read-only and it has many points of view. |
| The code refers to factions, and only the palette refers to colours **(PO)** | CSS must express semantics ("neutral unit", not "silver unit"). The names of the colours appear only in the `:root` block of `style.css`. |
| `assertAllData` is behind `Game.DEBUG` | It checks the whole state at each round, so it is off by default. |
| Event listeners are removed by an `AbortController` | Each `firstRender()` aborts the previous signal before attaching the listeners again, so there are no leaks. |

### Rules of the game

| Decision | Rationale |
|---|---|
| The majority is the default, and the unanimity is an option **(PO)** | See "The any-order principle" in Section 1. With the unanimity one defender stops any number of attackers, so a gate or a well-organised group can resist forever. With the majority numbers count, and an attack can need many units. Until December 2026 the unanimity was the only variant: the older recordings do not have the field `majority`, and they follow it. It is an option rather than a second module, because a single number changes: how many orders are enough. |
| The any-order principle **(PO)** | See Section 1. It is the basis of a fair game, as zero-knowledge with fairness is for what the players know. Until December 2026 the rules decided a unit while the fate of one of its attackers was still unknown, so a defence could be broken by stepping into an attacker. It was a mistake, not a tactic. |
| All the units that capture together are granted | Until December 2026 the rules granted only the first one of the list. The unit changed side anyway, but which intent was granted depended on the order. The messages and the recordings still name a single attacker, because there is room for one: it is only a description, and it decides nothing. |
| The neutral units are `Passive` | They are a fixed incentive that shapes the positioning. Neutral units that move randomly would add variance, without anything to learn from it. |
| `Kaleido` is the default pattern | It is `Snowflake` plus a randomly chosen cell, which becomes a hole and is reflected through the same 12-fold D6 symmetry (`getSnowflakeSymmetryCoords`). It gives a different terrain to each seed, without any change to the observations of the AI. It never touches a starting cell, nor the origin, and a breadth-first search checks that the map is still connected (`Map.areNonHoleCellsConnected`). After 30 failed attempts the pattern is a plain `Snowflake`. |
| `carvings` repeats the same step of `Kaleido` | One number is enough to go from an open map to one made of rooms, without drawing any layout by hand: all the maps stay symmetric, connected, and decided by their seed. When there is not enough room for the usual number of neutral units, there are fewer of them. |
| Starting cells are never holes **(PO)** | With some combinations of map length and degrees of freedom, a starting position would be a hole. The starting positions stay the same, because moving them would become a complex math problem, and that cell becomes a normal one. |
| Unfair rules are reported, not refused **(PO)** | A fair rule makes a finding more robust, but an unfair one can still be a good experiment. |
| The laboratory plays with scripted teams instead of training a model | A training takes much longer, and its outcome depends on luck. If a plan that follows a tactic does not beat a plan that ignores it, no model has a reason to learn it. The opposite is not true: the baseline ignores tactics that pay. |
| The maps of the laboratory are drawings | A person and a language model can both read them and draw new ones. They become positions, in the same format as the start of a recording. |
| A tactic is defined by what the units wanted to do, not by why they were stopped | The reasons depend on the rules, while the same definitions must work with any rules. |
| `SeededRandom` is xoshiro128\*\* | Fast and good 32-bit generator, about 20 lines of plain JS. It is owned by `Game`, and it makes the games reproducible. |
| The units have no name, and their ID is an emoticon **(PO)** | Each emoticon of the pool `unitEmojis` is used once per game. Only the maps with more units than emoticons (length 20 or more) use them again, with a numeric suffix. In some old recordings, whose units are called `u1`, `u2`, and so on, the replay viewer shows an emoticon anyway. |
| Game over stops the game for that player | The server ignores any command received after that. |

### What the players know

| Decision | Rationale |
|---|---|
| Zero-knowledge with fairness **(PO)** | See Section 1. Events about units that the player cannot see are not sent, except for the units that the player has just lost. Neutral units seen in the past are remembered as ghosts. |
| Queued enemy intents are never shown **(PO)** | In a per-player replay, the units of the other players have no arrows, like in the live game: the signs of the outcomes show the intents that were just resolved. The global view shows all the queued intents. |
| Nobody is told what a captured unit was trying to do | It could be known, because the denied intents of the units in sight are. But the unit has changed side, and its past goes with it: it is simpler, and it gives no advantage to whoever captures. It applies also to a unit that has stopped another one, and that was captured in the same round: it is shown, with the intent of its attacker. |
| Each player has its own coordinates | `globalToLocal` and `localToGlobal` translate everything that travels, so that the starting cell is always (0,0). The rotations are [0,2,4] for the hexagon and [0,3] for the rhombus, i.e. 120° and 180° apart: the "forward" direction is the same for everybody. |
| The server sends the holes | The client cannot calculate them, because `isHole` depends on the global coordinates. |
| Factions are swapped for each recipient | Each client sees its own units as `self`, and it cannot tell which seat the others occupy. |
| The sight is a rule **(PO)** | It decides which tactics are possible as much as the conflicts do, so it must be as easy to change. |
| The standard sight is still two steps | One step seemed to cure the games that never end, but not after a training: see [6. One-step sight](../modules/standard/experiments/6-one-step-sight/README.md). |
| The sight is a number of steps and, if needed, some directions, instead of a list of cells | They are easy to send and to record. Without directions, a number cannot favour a place or a side, and two units with the same sight see each other. The directions were added for the module `blinkers`, where a unit sees only ahead. |
| With some directions only, the view always goes farther from the unit | Otherwise, with two steps, it would come back to the sides of the unit through the cell ahead. What is in sight never depends on cells that the unit cannot see, so the pages and Python, which may not know all the holes, calculate the same as the server. |
| Whoever stops a unit is revealed, whatever the sight is | Otherwise a player would not know why its orders fail. With a sight of zero, it is the only thing that it knows. |
| Discoverable holes are an option, on by default **(PO)** | `unknownHoles` applies the principles of visibility to the holes. The server sends the holes in sight at each round, and each player remembers them. The engine does not change: the same seed gives the same game between bots, with or without the option. |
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
| The server is the authority, and everybody connects to it **(PO)** | The host decides the options, and can change them at any time. People, trained AIs and any other program use the same protocol, so there is only one server, which runs either in a tab or in Node.js. |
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
| The trained models run in plain JavaScript | ONNX.js and tf.js are much larger than the game itself. The model has three small layers, so it needs only a few lines. The outputs are the same as in PyTorch (they differ by less than 0.0001), and so is the strength of the player. A round with two bots takes about 5 ms on a map of length 9. |
| A trained player draws its actions, instead of always choosing the best one | It was trained in that way, and its games are less predictable. Measured with the current model against two `Hunter`, 100 games each: 80 victories by drawing, 85 by always choosing the best action. The difference is within the noise. |

### Recordings and replays

| Decision | Rationale |
|---|---|
| All the recordings are in the folder of their module **(PO)** | A game makes sense only with its rules. The recordings used to be in three places, depending on the program that had written them. The results of the trainings followed them, because they contain games too. |
| A captured unit is recorded with its own intent too | It is the clearest sign of a pincer: the unit wanted to flee, but somebody closed the way out. It is a separate field, so that whatever the players see does not change. |
| Each line contains all the units | Any round can be shown without playing the previous ones. A round with 40 units takes about 7 KB. |
| The visible cells are not recorded | The size of the file would be multiplied by the number of players. The replay viewer calculates them from the units, their sight, and the holes. |
| A game can be watched only when it is over **(PO)** | A recording shows everything. |
| The replay viewer asks the server for the recordings | The alternatives were a link to a file, which does not work between two local tabs, or a different way for each server. With a message, the same code works everywhere, and the server can refuse to show a game that is not over. The ID of the game is enough to watch it: it is a random UUID, known by its players and by the host only. |

### Training

| Decision | Rationale |
|---|---|
| The rules are written once, in JavaScript **(PO)** | A rule can be changed in one place, and its effects can be seen on the games and on the trained models. There used to be a second engine in Python, because it was faster than the messages. It was removed after playing the same 6,449 rounds on both, with the same units, owners and results. |
| The training exchanges bytes through a pipe **(PO)** | Measured with three players at length 9, in rounds per second: 300 with the messages, 800 with the Python engine, 10,000 with the pipe, 23,000 with four processes. The pipe costs almost nothing. Most of the time was spent on JSON texts, on the checks of the arguments (`console.assert`, silenced during a training) and on `Gamer.explore()`, which is now lighter. |
| The observations of the training are calculated in JavaScript | Otherwise the whole state of the games should travel, and Python should know the map. The price is one more version of the same encoding, kept in line by the tests. |
| The rules can change during a game, but not during a training **(PO)** | Watching a model that reacts to new rules is instructive. On the contrary, a model trained on rules that change halfway cannot be compared with anything: train one model for each set of rules. |
| Each unit is an agent, and the reward belongs to its team | Independent PPO is the simplest algorithm of its kind, and a strong baseline. The former program treated the units of a player as consecutive moments of one agent, so the rewards leaked from one unit to another. |
| All the units share one small policy | One network of about 36K parameters, for all the units and all the players. It can be trained without a GPU. With hidden layers of 64 it plays faster, but it learns less: after the same 100 seconds of training, it wins half of the games against two `Hunter`, instead of most of them. |
| The rewards are small, compared with the rivals, and partly personal | The three versions that were compared are in [1. Baseline](../modules/standard/experiments/1-baseline/README.md). |
| A position has the same format as the start of a recording | There is no other format to learn, and any recorded game can provide one. It is available to the training mode only, because it is meant for the exams of the models. |
| The recogniser compares two networks | The chances of winning depend mostly on the number of units. A second network that only counts them tells how much of a forecast comes from the position. |
| The recogniser guesses the owner of each unit, not only the winner | There are about 40 answers for each state instead of one, and they tell where something is happening. |
| By default the reward of a capture belongs to its attackers only | Sharing it makes the units cooperate, but they win much less: see the experiments 4, 9 and 10 in [EXPERIMENTS.md](EXPERIMENTS.md). |
| One exam for all the models | The experiments used to measure strength and habits with scripts that were never published, so nobody could repeat them. The exam is in Python, because it plays on the same fast engine as the training. |
| A recorded game can be read as text | A language model cannot watch `replay.html`, and watching the games is what has found the most. The drawing has the same format as the designed maps, so there is nothing else to learn. |
| The recogniser does not reward the players | Otherwise they would learn to please it rather than to win. |
| The training is recorded in the same format as the games | It can be watched in `replay.html`. Passing the tests does not mean that the behaviour is correct. |
