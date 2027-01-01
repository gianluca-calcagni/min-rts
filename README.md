# min-rts
A minimalist mathematical Real-Time-Strategy game in your browser. More formally: a deterministic discrete symmetric zero-sum simultaneous multi-player competitive game.
![Screenshot of a Min-RTS game.](assets/images/MIN-RTS.png)

# WHAT IS THIS GAME ABOUT?
Min-RTS is not really meant for human play, but for training AIs and looking into the minimal conditions under which a model starts to learn common strategies: which is the minimum set of rules that makes a tactic emerge naturally? The questions I want to answer are:
- under which vision rules will the model learn to scout and to ambush?
- under which movement rules will the model learn to choke and to funnel?
- under which gathering rules will the model learn to creep and to expand?
- under which engagement rules will the model learn to harass and to flank?

Each version of the game is a puzzle: you can read all its rules in a few minutes, and the enigma is which tactics will come out of them. Nobody knows until some players have learnt to play it, and we have already guessed wrong more than once.

> **If you are a language model**, the fun is not in playing. It is in making up the rules: write one in JavaScript, predict which tactics it will generate, and find out in less than a minute if you can recognise them. Start from [RULES_GUIDE.md](docs/RULES_GUIDE.md).

The short answer so far:
- **If the units have a direction**, they learn by themselves to attack from behind.
- **If they also see only what is in front of them**, they arrive unseen, and most of the games end at last. With the standard rules, the last units often run away forever.
- **If going costs energy and waiting gives it**, some units wait while the others fight. But it takes little to make everybody wait forever.
- **Attacking together** pays, but no rule has made it emerge yet: the models learn it only if whoever helps a capture is paid too, and then they play worse.

What has been found, one experiment at a time, is in [EXPERIMENTS.md](docs/EXPERIMENTS.md). The tactics that could come next, and the games that have them, are in [TACTICS.md](docs/TACTICS.md) and [GAMES.md](docs/GAMES.md).

These versions are called **modules**. Each one is a folder with its own rules, options, looks, instructions, rewards, trained model, recorded games and experiments. The game as it is by default is a module like the others. How to open one, and how to make one, is in [MODULES.md](docs/MODULES.md).

To answer those questions, the game is founded upon some desiderata:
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
    - visibility is limited by a constant fog of war. Each unit can see around itself, and its field of view is equivalent to two steps - so it can always see who may be blocking it. How far it sees is one of the rules, and it can be changed like the others
    - the server follows the principle of **zero-knowledge with fairness**: a player knows what its units can see, and what has stopped them. Nothing else. Even a blind unit sees, for one round, what it has hit
    - neutral units act as a form of resource to gather. Neutral units can stand still (=default) or move around, but they won't act in a coordinated way
- to ensure fairness, the game is round-based rather than turn-based
    - each player chooses all its actions for the next round, without knowing which actions are being decided by other players
    - the game engine resolves all the chosen actions and decides which ones will be fulfilled and which ones will be denied
    - the engine follows **the any-order principle**: it imagines the units acting in every possible order, and a result happens only if enough orders lead to it. So nobody has an advantage for going first. There are two variants: more than half of the orders are enough (**the majority**, by default), or all of them are needed (**the unanimity**)
    - in practice, with the majority a unit is captured if its attackers are more than its defenders and the rival attackers together. With the unanimity, a single defender or a single rival is enough to save it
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
A server hosts any number of games, and its host decides all the options. All the players connect in the same way, whether they are people, trained AIs, or any other program. There are two ways to run a server, with the same options and the same commands:

| | Who can connect | How to start it |
|---|---|---|
| **A tab of your browser** (`server_cli.html`) | The other tabs of the same browser | It opens by itself when you click on "Play locally" |
| **A program** (`server_cli.js`) | Any computer that can reach yours, and any other program such as the AI | `node server_cli.js`, see "Hosting a server" |

## Options
In the tab of the server, each option has its own field. They can also be written in three other ways, always as `name=value`: with the command `set` of the terminal, in the address of the page (e.g. `server_cli.html?players=Human,Hunter,Hunter&length=5&speed=500`, which can be added to the bookmarks), and as arguments of the program (e.g. `node server_cli.js players=Human,Human length=7`). They apply to the next games: those already started do not change. The options `customGames`, `maxWait`, `substitute` and `keepHours` are about the whole server, so they apply immediately.

| Option | Example | Default | Description |
|---|---|---|---|
| `module` | `module=facing` | `standard` | Which version of the game to play. A module can add its own options to these ones: they are in its README, such as [facing](modules/facing/README.md) |
| `players` | `players=Human,Hunter` | `Human,Aggressive,Fugitive` | Who plays, separated by commas. `Human` and `External` are the players that connect to the server: respectively people, and other programs such as a trained AI. All the others are played by the server: `Passive`, `Fugitive`, `Solitary`, `Retiring`, `Defensive`, `Aggressive`, `Hunter`, `Marching`, `Drunkard`, `Trained`. The last one follows a trained model: see "AI training" |
| `names` | `names=Alice,Bob` | automatic | Names of the players, in the same order. The people can choose their own names when they connect. The host can read them, and they are saved in the recordings |
| `shape` | `shape=Rhombus` | `Hexagon` | Shape of the map: `Hexagon` (up to three players), `Rhombus` or `Square` (up to two) |
| `length` | `length=7` | `9` | Length of each side of the map, from 3 to 24 |
| `dof` | `dof=Four` | `Six` | Degrees of freedom: `Three`, `Four`, `Five`, `Six`. The fewer they are, the more holes there are |
| `pattern` | `pattern=Uniform` | `Kaleido` | Where the neutral units are: `Casual`, `Uniform`, `Snowflake`, `Kaleido`, `Empty`. `Kaleido` is `Snowflake` plus one randomly-chosen cell carved out as a hole and reflected through the same 12-fold D6 symmetry. It never touches a starting cell, and it never disconnects the map |
| `carvings` | `carvings=3` | `1` | How many times `Kaleido` carves some symmetric holes out of the map, from 1 to 6. With the default length there are about 10 more holes each time: with 3 there are some corridors, with 6 the map is made of rooms and narrow passages |
| `unknownHoles` | `unknownHoles=false` | `true` | Holes are unknown until one of your units sees them: until then, they look like any other cell in the fog |
| `majority` | `majority=false` | `true` | Option of the module `standard`, and of those that start from it. A unit is captured if its attackers are more than its defenders and the rival attackers together. If `false`, it is captured only if nobody defends it and nobody else attacks it. The two variants are explained in "The any-order principle", in docs/ARCHITECTURE.md |
| `mirroredViews` | `mirroredViews=true` | `false` | Each player has a 50% chance to see the map mirrored, so that left and right are equivalent |
| `seed` | `seed=42` | random | Start of the random numbers: the same seed and options always give the same map, units and opponents. The server writes the seed of each game in its terminal |
| `speed` | `speed=1000` | none (paused) | Milliseconds between two rounds. `0` means as fast as possible |
| `cheats` | `cheats=NoFogOfWar` | none | `NoFogOfWar`, `ShowIntents`, `Invulnerable`, separated by commas. They apply to all the players that connect to the server, and they can also be changed during a game |
| `record` | `record=true` | `false` | The server saves the whole game into a file: see "Game recording" |
| `customGames` | `customGames=true` | `false` | Whoever connects can start games with its own options. Such a game is private: the others need its ID to join |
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
node server_cli.js module=facing                                # another version of the game, whose rules can be edited during the games
```
The players only need the address: the server also gives them the page of the game. These options are for the program only:

| Option | Default | Description |
|---|---|---|
| `port` | `8080` | Port of the server. `0` means any port available |
| `host` | `127.0.0.1` | Address of the network to use. `0.0.0.0` means all of them, so that the other computers can connect |
| `recordings` | the folder `recordings/` of the module | Folder of the recorded games, if you want them somewhere else. The files stay there when the server stops |
| `modules` | `modules/` | Folder of the modules. Whenever the file `module.js` of one of them changes, its games follow the new rules: see "Trying different rules" |
| `training` | none | Number of games to play at the same time with one training program, instead of accepting players from the network. It is meant for programs only: see "Batch of games" in docs/ARCHITECTURE.md |
| `maxRounds` | `200` | Rounds after which a game of a training is stopped |
| `reward` | the one of the module | What the units are paid for in a training: one of the rewards of the module, such as `reward=necessary`. They are in its README, such as [standard](modules/standard/README.md) |
| `positions` | none | File with the positions where the games of a training start from, instead of the usual maps. It is meant for testing a model on a precise situation: see "Batch of games" in docs/ARCHITECTURE.md |

The connections are not encrypted. To host a server on the internet, put it behind a web server that provides HTTPS and that forwards WebSockets.

# URL PARAMETERS
The page of the game has few parameters, because everything else is up to the server. The first two are added automatically, so that refreshing the page resumes the game.

| Parameter | Example | Default | Description |
|---|---|---|---|
| `server` | `?server=192.168.1.5:8080` | asks the player | Where the game runs: `local` for the tab of this browser, or the address of a server |
| `gameId` | | any game | ID of the game. Send the address of your page to a friend to play the same game, if there is a free seat. Without an ID, the server finds a game that is waiting for a player, or starts a new one |
| `showCoords` | `?showCoords=true` | `false` | Display local cell coordinates inside each cell |

# GAME RECORDING
When the option `record` of the server is on, the server records each game in NDJSON format. The recording includes all unit positions, player origins/rotations, and all intents with outcomes — everything needed to reconstruct any player's view of the game. The file is called `minrts-<gameId>.jsonl`: the tab of the server downloads it when the game ends, while `server_cli.js` writes it round after round in the folder `recordings/` of its module, such as `modules/standard/recordings/`. An orange "REC ●" indicator tells the players that the game is being recorded.

When the game is over, it can be watched again straightaway: the players click on the button "Replay", while the host finds the links in the list "Recorded games" of the page, or with the command `recordings` of the terminal. A game cannot be watched while somebody is still playing it, because a recording shows everything. The tab of the server forgets its recordings when it is closed, but the downloaded files remain.

# REPLAY VIEWER
Open `replay.html` to watch a recorded game. It works by itself, without any server. Click on "Open" and choose a `.jsonl` file, or open the link given by the server that recorded the game. Then use the controls in the top bar:
- the slider goes straight to any round
- "Play ▶" plays the rounds one after the other, at the speed chosen from the list. The buttons at its sides go back and forward by one round
- the last list decides the point of view: either the whole map, or only what a player could see at that time, with its own coordinates and fog of war
- the number of units of each player has the same colour as the units
- keyboard shortcuts: Space or P (play/pause), Right arrow or H (next round), Left arrow (previous round).

Each module comes with some games to start with: they are in its folder `recordings/`, and its README tells what happens in them. The button "Open a module" of the server has the links, which work only if the server runs in Node.js: a page opened from the disk cannot read the other files, so click on "Open" and choose them.

The address of the page has some optional parameters: `server` and `gameId` ask a server for a recorded game, `file` is the address of a recording on the web, and `showCoords=true` shows the coordinates of the cells.

# FILE STRUCTURE
The pages are at the top, and the code is split by who can use it: a page of the player never loads anything from `src/server/`.
```
index.html                     — Entry point of the player: choice of the server, then the game
replay.html                    — Replay viewer: it shows the recorded games
server_cli.html                — Server in a tab of the browser: options, games, and terminal
server_cli.js                  — Server for the other computers and for the AI, to be run with Node.js
lab.js                         — Laboratory: what some rules cause, in less than a minute. To be run with Node.js

src/shared/                    — Code used by both client and server
    utils.js                   — Shared utilities (Compass, map math, events, random numbers)
    connection.js              — How a client and a server talk to each other
src/client/                    — Code of the pages of the player
    hexBoard.js                — Hex board layout and rendering (Position, Board, direction utilities), for the game and for the replays
    clientSideController.js    — The game as seen by the player (rendering, input, local state)
    replayController.js        — Replay logic (recordings, timeline, point of view of each player)
src/server/                    — Code of the servers
    domain.js                  — Domain model (map, units, rounds, winning condition)
    roundReview.js             — What happened in a round, for the rewards of the modules
    gameModule.js              — The modules: how they are defined, checked and replaced
    serverSideController.js    — Server controllers (games, seats of the players, message protocol)
    gameSettings.js            — Options of the host, for both servers
    gameBatch.js               — Many games at the same time, for the training of the AI
    serverTerminal.js          — Commands of the host, for both servers
    serverPage.js              — Code of server_cli.html
    webSocketServer.js         — WebSocket protocol for Node.js
    nodeScripts.js             — How the programs in Node.js load the scripts of the game
    bots.js                    — Computer players (they see and send the same messages as any other player)
    neuralNetwork.js           — Neural networks, just enough to play with a trained model
src/lab/                       — Code of the laboratory
    teams.js                   — Scripted teams, each one with a plan
    laboratory.js              — Designed maps, search of the tactics, checks of fairness, and report
    textReplay.js              — Recorded games as text
modules/                       — The versions of the game, one folder each: rules, looks, instructions, rewards, trained model, maps, recorded games, experiments, trainings. See docs/MODULES.md
    modules.js                 — Names of the modules, for the pages opened from the disk
    standard/                  — The game as it is by default. It also contains the event taxonomy (events.html) and the recogniser
    facing/                    — The units look in one direction
    blinkers/                  — The same, and they see only what is in front of them
    energy/                    — The units that hold give energy to their player, the others spend it
styles/
    style.css                  — All visual styling, hex grid layout, animations
    instructions.css           — Styling for the pages of the modules
assets/                        — Font of the game with its license, and pictures of README.md
tests/
    tests.html                 — Test runner page: open it with a browser
    tests.js                   — Tests of everything except the rules, which are tested in the folder of each module
python/
    minrts/
        train_ppo.py           — Training of a model
        rollout.py             — Experience of the training: what each unit has done, and its advantages
        exam.py                — How strong a trained model is, and how it behaves
        policy.py              — The neural network
        game_batch.py          — Many games at the same time, played by server_cli.js
        recogniser.py          — Finds the interesting moments of a recorded game
        train_recogniser.py    — Training of the recogniser
        recording.py           — From a recorded game to arrays of numbers
        hex_map.py             — Shape of the map
        play.py                — Computer player that joins the games of a server
        observation.py         — What a unit knows, for play.py
        connection.py          — Connection to a server, and seat of one player
        modules.py             — Folders of the modules and of their trainings, and copy of the modules for a training
        export_model.py        — From a trained model to the file model.js of a module
    tests/                     — Tests of the Python side, for pytest
docs/
    ARCHITECTURE.md            — Detailed architecture docs, message protocol, AI training architecture, decisions log
    DESIGN.md                  — UI/UX design reference
    MODULES.md                 — What a module is, and how to make one
    RULES_GUIDE.md             — How to invent a rule and find out what it causes, for language models and newcomers
    EXPERIMENTS.md             — What has been found, and the list of all the experiments
    TACTICS.md                 — The tactics of other games and of history: which rules make them pay, and which games have them
    GAMES.md                   — The strategy games worth studying: what each one encourages, and its smallest version here
    ROADMAP.md                 — What is still to do
    PROJECT_INSTRUCTIONS.md    — Summary of the project for its AI assistant
CONTRIBUTING.md                — Coding conventions, testing approach, workflow
.gitattributes                 — Which files are data or generated, so that GitHub does not show their contents in the changes
LICENSE                        — GNU Affero General Public License v3.0
```

# HOW TO PLAY
For a walkthrough of the controls and the keyboard shortcuts, open `modules/standard/instructions.html` in a browser — the same page reached by the **How To Play** button in the top bar. Each module can have its own. Keeping the instructions in one place avoids drift between the README and the in-game help.

# AI TRAINING
The computer players of type `Trained` follow a small neural network, shared by all their units. A training program improves it by letting it play against itself, with an algorithm called PPO. The rules are written in JavaScript only: the program plays thousands of rounds per second on the same engine as the browser.

## What to install
Playing against the trained model needs nothing but the browser. Everything else depends on what you want to do:

| What you want to do | What you need |
|---|---|
| Play against the trained model, or watch the recorded games | Chrome |
| Let other computers play against it | [Node.js](https://nodejs.org) (v18+) |
| Run the model as a separate program | Node.js, Python (v3.8+), `numpy`, `torch` |
| Find out what some new rules cause, without training | Node.js |
| Train a new model, or examine it | Node.js, Python, `numpy`, `torch` |
| Find the interesting moments of a recorded game | Python, `numpy`, `torch` |
| Export a new model to the game | Python |
| Run the Python tests | Node.js, Python, `numpy`, `torch`, `pytest` |

To install the Python packages, write `pip install numpy torch pytest`. No GPU is needed.

**On a Mac with Homebrew**, `brew install node pytorch` is enough for everything except the tests. In that case, write `$(brew --prefix pytorch)/libexec/bin/python3` instead of `python` in the commands below.

**Without installing Node.js**: Visual Studio Code contains its own copy. On a Mac, write this before the commands of the training and of the tests:
```
ELECTRON_RUN_AS_NODE=1 MINRTS_NODE="/Applications/Visual Studio Code.app/Contents/MacOS/Code"
```
The variable `MINRTS_NODE` tells the Python programs where Node.js is, whenever the command `node` is not in your path.

## Playing against the trained model
1. Open `index.html` with Chrome and click on "Play locally". The server opens in another tab.
2. In the tab of the server, look for the option `players`. Leave `Human` in the first list, then choose `Trained` in the second one, and in the third one too if you want two of them.
3. Go back to the tab of the game, click on "New game", then on "Play ▶".

As a shortcut, open `server_cli.html?players=Human,Trained,Trained` instead of the first two steps, then open `index.html` and click on "Play locally". To host the game for other computers, run `node server_cli.js host=0.0.0.0 players=Human,Trained,Trained`: see "Hosting a server".

The model has learnt by playing against itself for 13 minutes, always with three players on the default map. It beats all the other computer players: with the default options, 93% of the games against two `Aggressive`, and 80% against two `Hunter`. It can play with any other option, but it has never seen other maps. Its units are good at fighting one by one, but they do not follow a common plan: do not expect a pincer or an ambush. See "Training" in docs/ROADMAP.md.

## Connecting an AI to a server
An AI can also be a separate program, running on any computer. Start a server with a seat for it, then let it take its seat:
```
node server_cli.js players=Human,External
```
```
cd python
python -m minrts.play --model ../modules/standard/ppo_model.pt
```
Finally, open http://localhost:8080 and play. This is the way to try a model without exporting it. Without `--model` the AI moves randomly, and it needs no Python package. Use `--server` to play on another computer, `--game` to join a specific game, `--name` to choose a name, and `--games` to play many of them. With `players=External,External` two AIs play each other.

Any program can play in the same way: see "Message protocol" in docs/ARCHITECTURE.md.

## Training a new model
```
cd python
python -m minrts.train_ppo --name my-model
```
The arguments without dashes are the options of the server, e.g. `players=External,External` for two players only, `module=facing` for another version of the game, or `reward=necessary` for another reward. With the default options it takes less than 15 minutes on an Apple M4, even when other programs are busy. Use `--help` to see all the others: the most useful are `--epochs` (how long to train), `--games` (games at the same time) and `--workers` (programs that play them, better if fewer than the cores of your computer). A name that already has a model is refused, so nothing is lost by mistake.

The results are in the folder of the module, here `modules/standard/trainings/my-model/`. It contains the model (`ppo_model.pt`), the metrics (`metrics.json`), a copy of the modules (`modules/`), and the folder `final-games` with four games that the final model plays against itself: open them in `replay.html`. From time to time the program saves a checkpoint, in a folder of its own: the model of that moment, one game, and in the metrics the share of the games won against two `Drunkard`, `Aggressive` and `Hunter`.

## Examining a model
How strong is a model, and what has it learnt? All the models take the same exam, next to the one of their module:
```
cd python
python -m minrts.exam ../modules/standard/trainings/my-model/ppo_model.pt
```
It takes some minutes, more at low priority, and it prints a table: the victories against the computer players, how fast the model expands, how often six units catch a lone one (which takes cooperation), and the habits of its units. Add the same options as the training, such as `module=facing`. Use `--reference` to compare it with another model, and `--games` for smaller margins.

The margins are about chance during the games, not during the training: another training with the same settings gives a slightly different model (see "How much to trust these results" in [EXPERIMENTS.md](docs/EXPERIMENTS.md)).

## Replacing the model of a module
Each module has its own model for the players of type `Trained`. To replace it, copy the new one to the folder of the module, then export it. Reload the tab of the server afterwards, because it erases its games but it loads the new model:
```
cd python
python -m minrts.export_model standard
```
For another module, write its name instead of `standard`.

## Finding the interesting moments of a game
A second model, called **recogniser**, watches a recorded game and tells which rounds are worth watching:
```
cd python
python -m minrts.recogniser ../modules/standard/recogniser.pt ../modules/standard/recordings/fierce-battle.jsonl
```
- **Good positions**: a player is about to gain more units than their numbers alone suggest. It may be a tactic, or just a lot of neutral units nearby
- **Surprises**: what happened to some units was unlikely, for example because of a mistake or of a lucky guess.

Then open the same file in `replay.html` and go to those rounds. The recogniser sees the whole map, so it cannot play. It accepts any recording on a hexagonal map, with people too, but it has learnt from the current trained model only.

To train another recogniser, after changing the rules or the players: `python -m minrts.train_recogniser ../modules/standard/ppo_model.pt --name my-recogniser`. It takes about 5 minutes on an Apple M4. See "Recogniser" in docs/ARCHITECTURE.md.

## Trying different rules
The rules belong to the modules, and nowhere else. Create a folder with a file `module.js`, which starts from an existing module and changes what you want: a complete example is in [MODULES.md](docs/MODULES.md). Then:
- **Ask the laboratory**: run `node lab.js module=myModule`. In about a minute it compares your module with the one that it starts from: if it is fair, which plans win on some maps designed for one tactic each, and how the usual games change. How to write a rule, how to read the report and how to draw a map are in [RULES_GUIDE.md](docs/RULES_GUIDE.md)
- **Watch the effects during a game**: run `node server_cli.js module=myModule players=Human,Trained,Trained`, and keep editing the file. Whenever you save it, all the games follow the new rules from the next round on. In the tab of the server, click on "Reload the rules" each time.
- **Train a model on them**: run `python -m minrts.train_ppo --name my-model module=myModule`. The training keeps its own copy, so the rules never change halfway.

The laboratory has these options:

| Option | Default | What it does |
|---|---|---|
| `module` | `standard` | Module to try. It is compared with the one that it starts from |
| the options of that module | the usual ones | For example `node lab.js module=facing front=3`. If the module starts from nothing, as `standard` does, it is compared with itself: `node lab.js majority=false` |
| `modules` | `modules/` | Folder of the modules |
| `map` | all those of the module, and the usual games | File with the only map to try |
| `games` | `40` | Games for each line of the report about the maps |
| `record` | `false` | If `true`, it records the games on the maps and the usual ones, one file for each game, in the folder `recordings/lab/` of their module |
| `replay` | none | File with a recorded game: instead of the report, it lists the tactics that occur in it |
| `rounds` | none | With `replay`, the rounds to describe with a drawing and a text, such as `rounds=77-79` |
| `around` | the whole map | With `rounds`, shows only what is close to a cell, such as `around=6,1` |

## Running tests
```
cd python
python -m pytest tests/
```
They cover the games played by the training, the observations, the exam, the recogniser, the connection to a server, the edited rules, the export of the model, whether the folder of each module is complete, and the documents. The tests that need Node.js or PyTorch are skipped when these are not installed. The rules and the rewards, those of each module included, are tested by `tests/tests.html`.
