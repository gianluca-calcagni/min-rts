# min-rts
A minimalist mathematical Real-Time-Strategy game in your browser. More formally: a deterministic discrete symmetric zero-sum simultaneous multi-player competitive game.
![Screenshot of a Min-RTS game.](assets/images/MIN-RTS.png)

# WHAT IS THIS GAME ABOUT?
Min-RTS is not really meant for human play, but for training AIs and looking into the minimal conditions under which a model starts to learn common strategies. The questions I want to answer are:
- under which vision rules will the model learn to scout and to ambush?
- under which movement rules will the model learn to choke and to funnel?
- under which gathering rules will the model learn to creep and to expand?
- under which engagement rules will the model learn to harass and to flank?

For that reason, the game is founded upon some desiderata:
- the players take control of individual units on a finite map
- gameplay is based on local repositioning of the units
- time is elapsing in a discrete way rather than continuously
- players lack complete/perfect knowledge about their opponents
- options / features / possible actions must be as minimum as possible
- rules must be deterministic and fair.

Surprisingly, there are very compelling consequences when the desiderata are fulfilled thoroughly:
- minimality enforces a 2D discrete map with finite degrees of freedom in movement
    - a hexagonal board can visually accommodate from 3 to 6 degrees of freedom (depending on the number of "holes" you choose to include in the board)
    - a hexagonal board can also host up to three opposing players, all equidistant from each other
    - the board is finite but it does not have borders: in that way, only local positioning matters
    - homogeneity, isotropy, and achirality are enforced so that the AI models cannot exploit the coordinate system to gain hidden knowledge. Each player has its own origin and its own North. Achirality is optional: hexagonal maps are not identical to their mirror image, so it requires the parameter `mirroredViews`
        - in particular, that means that the board's coordinates are modelled as a finite normed vector space
- minimality also enforces that units can be lost or acquired by means of local repositioning only
    - units are not allowed to stack together in a single place: in that way, tactical positioning becomes a necessary skill to train
    - individual units can be moved separately, but each can only perform a single step per round
    - you can capture new units by attempting to reposition into their current position, as long as they don't move away in the meanwhile
    - to ensure fairness, the rule applies to enemy units or friendly units alike. That means that you can "defend" a friendly unit from being captured by attempting to reposition into it
- incomplete knowledge means that each player needs to understand the "intentions" of the others
    - visibility is limited by a constant fog of war. Each unit can see around itself, and its field of view is equivalent to two steps - so it can always see who may be blocking it
    - neutral units act as a form of resource to gather. Neutral units can stand still (=default) or move around, but they won't act in a coordinated way
- to ensure fairness, the game is round-based rather than turn-based
    - each player chooses all its actions for the next round, without knowing which actions are being decided by other players
    - the game engine resolves all the chosen actions and decides which ones will be fulfilled and which ones will be denied
    - tactical denying becomes a necessary skill to have in order to disrupt the intentions of the opposing players
    - the game is lost when you lose all your units; the game is won when you capture all the units in the map.

# HOW DO YOU IMPLEMENT ALL THAT?
- the game board is composed by individual cells, and each cell has its own pair of global coordinates
- from the point of view of each player, the starting cell has local coordinates (0,0)
- cells are usually disposed in a hexagonal shape, but a few more shapes are available (square and rhombus)
- hexagonal boards are split into six hidden sextants (similarly, square boards are split into four quadrants)
- the shape of the board is purely visual: what really matters are the degrees-of-freedom in movement
- the degrees-of-freedom in movement are either 3, 4, 5, or 6. In such cases, each cell will be adjacent to some holes (respectively 3, 2, 1, or 0)
- beyond the edges of the map there are faded copies of the cells on the other side. They do not represent actual borders, since crossing units will be teleported on the other side
- each cell can host up to one unit, and each unit has up to one owner
- passive units at the start of each game can be located randomly (casual), equidistributed (uniform), symmetrically (snowflake), or symmetrically with an extra randomly-placed symmetric hole pattern (kaleido, the default)
- opposing players at the start of each game are located as distant as possible from each other
- computer-controlled players can be passive, fugitive, solitary, retiring, defensive, aggressive, hunters, marching, or drunkards. They can also follow a trained model
- by default, you play against two computer-controlled players: a fugitive and an aggressive. Neutral resource units are passive — they hold their starting positions and only move once captured
- by default, the map is hexagonal with side-length = 9 and degrees-of-freedom = 6
- each unit belongs to a faction: your own pieces are always light blue, the other competing players are orange and (in three-player games) pink, and neutral pieces are black with a silver rim. The server swaps the factions for each recipient, so that each client always sees its own units as light blue, without being able to tell which seat the others occupy from the faction alone
- click on each of your units and decide which direction it should move to at the next round
- once a direction is chosen, the unit will keep moving in that direction for good (but you can stop it anytime).

# HOW DO I INSTALL IT?
- To install the game, just clone this repository and open the file index.html with a browser
- only Chrome is supported at the moment
- the page asks which server to use. Click on "Play locally" to play in your own browser: the server opens in another tab, then you can go back to the tab of the game. Nothing else is needed, not even a network. Keep the tab of the server open, because closing it erases all its games
- by default, the game is on pause. Click on the "Play ▶" button to start the game. The button toggles to "Pause ⏸" when the game is running
- the current round number is shown in the top bar
- press H to manually advance by one round, even when the game is on pause
- refreshing the page resumes the game where you left it, on pause, as long as the server is running. If somebody else is playing with you, the game waits for you
- the options of the game are in the tab of the server: change them there, then click on "New game"
- click on "New game" to start again on the same server; the back button of the browser returns to the previous game
- click on the button "How To Play" to see additional instructions.

# THE SERVER
A server hosts any number of games, and its host decides all the options. All the players connect in the same way, whether they are people, trained AIs, or training programs. There are two ways to run a server, with the same options and the same commands:

| | Who can connect | How to start it |
|---|---|---|
| **A tab of your browser** (`server_cli.html`) | The other tabs of the same browser | It opens by itself when you click on "Play locally" |
| **A program** (`server_cli.js`) | Any computer that can reach yours, and any other program such as the AI | `node server_cli.js`, see "Hosting a server" |

## Options
In the tab of the server, each option has its own field. They can also be written in three other ways, always as `name=value`: with the command `set` of the terminal, in the address of the page (e.g. `server_cli.html?players=Human,Hunter,Hunter&length=5&speed=500`, which can be added to the bookmarks), and as arguments of the program (e.g. `node server_cli.js players=Human,Human length=7`). They apply to the next games: those already started do not change. The last four options are about the whole server, so they apply immediately.

| Option | Example | Default | Description |
|---|---|---|---|
| `players` | `players=Human,Hunter` | `Human,Aggressive,Fugitive` | Who plays, separated by commas. `Human` and `External` are the players that connect to the server: respectively people, and other programs such as a trained AI. All the others are played by the server: `Passive`, `Fugitive`, `Solitary`, `Retiring`, `Defensive`, `Aggressive`, `Hunter`, `Marching`, `Drunkard`, `Trained`. The last one follows a trained model: see "AI training" |
| `names` | `names=Alice,Bob` | automatic | Names of the players, in the same order. The people can choose their own names when they connect. The host can read them, and they are saved in the recordings |
| `shape` | `shape=Rhombus` | `Hexagon` | Shape of the map: `Hexagon` (up to three players), `Rhombus` or `Square` (up to two) |
| `length` | `length=7` | `9` | Length of each side of the map, from 3 to 24 |
| `dof` | `dof=Four` | `Six` | Degrees of freedom: `Three`, `Four`, `Five`, `Six`. The fewer they are, the more holes there are |
| `pattern` | `pattern=Uniform` | `Kaleido` | Where the neutral units are: `Casual`, `Uniform`, `Snowflake`, `Kaleido`, `Empty`. `Kaleido` is `Snowflake` plus one randomly-chosen cell carved out as a hole and reflected through the same 12-fold D6 symmetry. It never touches a starting cell, and it never disconnects the map |
| `unknownHoles` | `unknownHoles=false` | `true` | Holes are unknown until one of your units sees them: until then, they look like any other cell in the fog |
| `mirroredViews` | `mirroredViews=true` | `false` | Each player has a 50% chance to see the map mirrored, so that left and right are equivalent |
| `seed` | `seed=42` | random | Start of the random numbers: the same seed and options always give the same map, units and opponents. The server writes the seed of each game in its terminal |
| `speed` | `speed=1000` | none (paused) | Milliseconds between two rounds. `0` means as fast as possible |
| `cheats` | `cheats=NoFogOfWar` | none | `NoFogOfWar`, `ShowIntents`, `Invulnerable`, separated by commas. They apply to all the players that connect to the server, and they can also be changed during a game |
| `record` | `record=true` | `false` | The server saves the whole game into a file: see "Game recording" |
| `customGames` | `customGames=true` | `false` | Whoever connects can start games with its own options. The training of the AI needs it |
| `maxWait` | `maxWait=5` | none (forever) | Minutes that a player can keep the others waiting, before a computer player takes its place |
| `substitute` | `substitute=Hunter` | `Aggressive` | Type of the computer player that takes the place of somebody else |
| `keepHours` | `keepHours=2` | `24` | Hours before erasing a game that nobody is playing |

## Commands
Write `help` in the terminal of the server to see the list of the commands: `settings`, `set`, `new`, `games`, `cheat`, `kick`, `replace`, `end`, `recordings`, `clear`. For example, `new length=5` prepares a game for the next player, `cheat 1a2b NoFogOfWar on` removes the fog from a running game, and `kick 1a2b p2` gives the seat of the second player to somebody else.

## Playing with other people
- Choose more than one `Human` in the option `players`. Whoever connects takes the first free seat, unless the address of the page contains the ID of a specific game.
- A round is played when everybody is ready. If somebody keeps the others waiting, a message appears near the number of the round.
- If somebody leaves, the game waits. The host decides for how long with the option `maxWait`: when the time is over, a computer player takes the place of whoever is late, even if still connected.
- The button "Resign" does the same straightaway. The others go on, and nobody tells them what has happened.
- The host can use the commands `kick`, to let somebody else take a seat, and `replace`, to give it to a computer player.

## Hosting a server
You need [Node.js](https://nodejs.org) (v18+), and nothing else.
```
node server_cli.js                                              # only this computer can connect, at http://localhost:8080
node server_cli.js host=0.0.0.0 players=Human,Human             # the other computers can connect too, and two people play each other
node server_cli.js players=Human,External                       # a person against a trained AI: see "AI training"
```
The players only need the address: the server also gives them the page of the game. These options are for the program only:

| Option | Default | Description |
|---|---|---|
| `port` | `8080` | Port of the server. `0` means any port available |
| `host` | `127.0.0.1` | Address of the network to use. `0.0.0.0` means all of them, so that the other computers can connect |
| `recordings` | `recordings/` | Folder of the recorded games. The files stay there when the server stops |

The connections are not encrypted. To host a server on the internet, put it behind a web server that provides HTTPS and that forwards WebSockets.

# URL PARAMETERS
The page of the game has few parameters, because everything else is up to the server. The first two are added automatically, so that refreshing the page resumes the game.

| Parameter | Example | Default | Description |
|---|---|---|---|
| `server` | `?server=192.168.1.5:8080` | asks the player | Where the game runs: `local` for the tab of this browser, or the address of a server |
| `gameId` | | any game | ID of the game. Send the address of your page to a friend to play the same game, if there is a free seat. Without an ID, the server finds a game that is waiting for a player, or starts a new one |
| `showCoords` | `?showCoords=true` | `false` | Display local cell coordinates inside each cell |

# GAME RECORDING
When the option `record` of the server is on, the server records each game in NDJSON format. The recording includes all unit positions, player origins/rotations, and all intents with outcomes — everything needed to reconstruct any player's view of the game. The file is called `minrts-<gameId>.jsonl`: the tab of the server downloads it when the game ends, while `server_cli.js` writes it in its folder round after round. An orange "REC ●" indicator tells the players that the game is being recorded.

When the game is over, it can be watched again straightaway: the players click on the button "Replay", while the host finds the links in the list "Recorded games" of the page, or with the command `recordings` of the terminal. A game cannot be watched while somebody is still playing it, because a recording shows everything. The tab of the server forgets its recordings when it is closed, but the downloaded files remain.

# REPLAY VIEWER
Open `replay.html` to watch a recorded game. It works by itself, without any server. Click on "Open" and choose a `.jsonl` file, or open the link given by the server that recorded the game. Then use the controls in the top bar:
- the slider goes straight to any round
- "Play ▶" plays the rounds one after the other, at the speed chosen from the list. The buttons at its sides go back and forward by one round
- the last list decides the point of view: either the whole map, or only what a player could see at that time, with its own coordinates and fog of war
- the number of units of each player has the same colour as the units
- keyboard shortcuts: Space or P (play/pause), Right arrow or H (next round), Left arrow (previous round).

The address of the page has some optional parameters: `server` and `gameId` ask a server for a recorded game, `file` is the URL of a recording on the web, and `showCoords=true` shows the coordinates of the cells.

# FILE STRUCTURE
The pages are at the top, and the code is split by who can use it: a page of the player never loads anything from `src/server/`.
```
index.html                     — Entry point of the player: choice of the server, then the game
replay.html                    — Replay viewer: it shows the recorded games
instructions.html              — How To Play page (opened by the "How To Play" button)
events.html                    — Event taxonomy: everything that can happen, with its rules and its look
server_cli.html                — Server in a tab of the browser: options, games, and terminal
server_cli.js                  — Server for the other computers and for the AI, to be run with Node.js

src/shared/                    — Code used by both client and server
    utils.js                   — Shared utilities (Compass, map math, events, random numbers)
    connection.js              — How a client and a server talk to each other
src/client/                    — Code of the pages of the player
    hexBoard.js                — Hex board layout and rendering (Position, Board, direction utilities), for the game and for the replays
    clientSideController.js    — The game as seen by the player (rendering, input, local state)
    replayController.js        — Replay logic (recordings, timeline, point of view of each player)
src/server/                    — Code of the servers
    domain.js                  — Domain model (game logic, conflict resolution)
    serverSideController.js    — Server controllers (games, seats of the players, message protocol)
    gameSettings.js            — Options of the host, for both servers
    serverTerminal.js          — Commands of the host, for both servers
    serverPage.js              — Code of server_cli.html
    webSocketServer.js         — WebSocket protocol for Node.js
    bots.js                    — Computer players (they see and send the same messages as any other player)
    neuralNetwork.js           — Neural networks, just enough to play with a trained model
    trainedModel.js            — Trained model of the players of type "Trained". Generated by python/minrts/export_model.py
styles/
    style.css                  — All visual styling, hex grid layout, animations
    instructions.css           — Styling for instructions.html and events.html
assets/                        — Font of the game with its license, and pictures: README.md (images/), How To Play (gifs/), event taxonomy (events/)
tests/
    tests.html                 — Test runner page: open it with a browser
    tests.js                   — Automated test suite
python/
    minrts/                    — Python game engine + RL training (see "AI Training" section)
    tests/                     — pytest tests (coordinates, engine, export of the model)
    ppo_model.pt               — Trained model, as saved by the training. trainedModel.js comes from it
docs/
    ARCHITECTURE.md            — Detailed architecture docs, message protocol, AI training architecture, decisions log
    DESIGN.md                  — UI/UX design reference
    ROADMAP.md                 — What is still to do
    PROJECT_INSTRUCTIONS.md    — Summary of the project for Claude
CONTRIBUTING.md                — Coding conventions, testing approach, workflow
LICENSE                        — GNU Affero General Public License v3.0
```

# HOW TO PLAY
For a walkthrough of the controls and the keyboard shortcuts, open `instructions.html` in a browser — the same page reached by the **How To Play** button in the top bar. Keeping the instructions in one place avoids drift between the README and the in-game help.

# AI TRAINING
The project includes a full RL training pipeline. A shared per-unit policy network (~13K parameters) is trained via self-play PPO, outputs are saved as NDJSON recordings, and the recordings play back in `replay.html` unchanged.

## Prerequisites
```
pip install torch pytest
```
Node.js (v18+) is required for training against the canonical JS engine, and for connecting an AI to a server. Nothing is required for playing against the model of this repository.

## Playing against a trained AI
Choose `Trained` in the option `players` of the server, e.g. `players=Human,Trained`. It works in the tab of the browser too, because the model is a script like the others (`src/server/trainedModel.js`). It is an early model, meant to show that everything is connected: it usually beats the players that do not fight back, and it loses against `Hunter` and `Aggressive`.

After training a new model, export it so that the players of type `Trained` use it. This does not need PyTorch:
```
cd python
python -m minrts.export_model ppo_model.pt
```

## Connecting an AI to a server
An AI can also be a separate program, running on any computer. Start a server with a seat for it, then let it take its seat:
```
node server_cli.js players=Human,External
```
```
cd python
python -m minrts.play --model ppo_model.pt
```
Finally, open http://localhost:8080 and play. This is the way to try a model without exporting it. Without `--model` the AI moves randomly, and PyTorch is not needed. Use `--server` to play on another computer, `--game` to join a specific game, `--name` to choose a name, and `--games` to play many of them. With `players=External,External` two AIs play each other.

Any program can play in the same way: see "Message protocol" in docs/ARCHITECTURE.md.

## Training against the Python engine (fast iteration)
```
cd python
python -m minrts.train_ppo --map-length 9 --num-players 2 --epochs 200
```
This trains entirely in-process using `python/minrts/engine.py`. Recordings are saved to `recordings/ppo_epoch_*.jsonl` at the `--record-every` interval. Open any of them in `replay.html` to watch the agent's progress.

## Training against the JS engine (canonical)
```
cd python
python -m minrts.train_ppo_js --scripts-dir /path/to/this/repo \
    --map-length 9 --num-players 2 --epochs 200
```
This starts a private `server_cli.js`, and all the games are played there: each player has its own connection, as any other player does. Slower than the Python engine, but it uses the canonical rules. Recommended for final training runs and for comparing against browser gameplay.

## Running tests
```
cd python
python -m pytest tests/ -v
```
Covers coordinate math, canonical wrapping, random numbers, conflict resolution, visibility, full random-game smoke tests, and the export of the model.

## Engine comparison
```
python -m minrts.compare_engines --scripts-dir /path/to/this/repo --num-games 5
```
Plays the same games on both engines and compares unit positions round-by-round: they must be identical. It needs Node.js. See "Engine comparison" in docs/ARCHITECTURE.md.

## File layout (Python side)
| File | Purpose |
|---|---|
| `engine.py` | Reference implementation of the game engine |
| `coords.py` | Coordinate math (Compass, canonical coordinates, translations) |
| `prng.py` | Random numbers, the same as in the JS engine |
| `observation.py` | Observation encoding (19-cell neighborhood, rotated to player frame) |
| `policy.py` | REINFORCE policy network |
| `recording.py` | NDJSON writer matching the JS recording format |
| `train.py` | REINFORCE self-play training loop |
| `train_ppo.py` | PPO self-play training loop (Python engine) |
| `train_ppo_js.py` | PPO self-play training loop (JS engine via `server_cli.js`) |
| `connection.py` | Connection to a server, and seat of one player |
| `js_bridge.py` | `JSGameEngine`: whole games on a server, private by default, for the training |
| `play.py` | Computer player that joins the games of a server |
| `export_model.py` | Exports a trained model to `trainedModel.js`, for the players of type `Trained` |
| `compare_engines.py` | Engine comparison driver |

# REMARKS
- the color palette is color-blind friendly
- units have no name: each one is identified by its own emoticon, assigned deterministically from the game seed so that replays are visually identical across runs
- units bump towards the next cell when their actions are blocked, and also when they capture or defend another unit. A captured unit flashes with the colours of both players
- CSS3 animations are used to help the visualization of all unit's movements
- a player can see what the visible units have just done, but never what they are about to do
- neutral units seen in the past are shown as pale ghosts in the fog, but they may not be there anymore. A ghost also reveals who has just captured one of your units out of sight

# FUTURE WORK
The game, the servers, the replay viewer, and the connection with the AI are complete. The current trained model is only a first attempt: its training is on hold, and it will be resumed in the future. See docs/ROADMAP.md for what is still to do. There are no plans for a commercial version of this game.

# LICENSE
MIN-RTS is released under the **GNU Affero General Public License v3.0** (AGPL-3.0). See the `LICENSE` file for the full text.

In plain English: you can download it, play with it, modify it, and share your modifications — as long as anyone you distribute it to (including users interacting with it over a network) gets the same freedoms and access to the modified source code. Commercial forks are permitted but they must also be AGPL-3.0, which effectively rules out closed-source commercial redistribution. The standard FSF network-use clause closes the "SaaS loophole": if you run a modified version on a public server, you must make the modified source available to its users. In that case, change the link "Source code" in `index.html` and in `instructions.html`, so that it leads to your version.

The font [IBM Plex Sans](https://github.com/IBM/plex) has its own license, the SIL Open Font License 1.1: see `assets/fonts/OFL.txt`. The emoticons are text, drawn by the device of each player. In the screenshot and in the gifs they are drawn with [Noto Color Emoji](https://github.com/googlefonts/noto-emoji), which has the same license.

# WHO I AM
My name is Gianluca Calcagni, born in Italy, with a Master of Science in Mathematics. I am currently (2026) working in IT as a consultant with the role of Salesforce Certified Technical Architect. My opinions do not reflect the opinions of my employer or my customers. Feel free to contact me on [Twitter](https://x.com/gclazio) or [Linkedin](https://www.linkedin.com/in/gianluca-calcagni-72a91950/).
