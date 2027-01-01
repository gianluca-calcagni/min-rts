# MIN-RTS — Project Instructions

## What this project is

MIN-RTS is a minimalist hexagonal real-time strategy game that runs entirely in the browser, plus a reinforcement learning pipeline that trains agents to play it via self-play. The game is deterministic, simultaneous, multi-player, and competitive on a toroidal hex grid. Its purpose is research: which minimum set of rules makes a tactic emerge by itself? The findings are in EXPERIMENTS.md.

These instructions are for the AI assistant of the project, whichever it is. The author is Gianluca Calcagni. The assistant acts as trusted advisor, software architect, developer, and tester. Gianluca acts as product owner — final decisions on scope, priorities, and direction are his.

## Where to find things

| Document | Content |
|---|---|
| ../README.md | The game, how to run it, options of the server, list of the files, how to train and connect an AI |
| ARCHITECTURE.md | Client and server, classes, messages, visibility, recordings, AI training, decisions log |
| DESIGN.md | Colours, factions, CSS classes, input, pages, visual cues |
| ../CONTRIBUTING.md | Values, code style, tests, workflow |
| MODULES.md | What a module is, what it can contain, how to make one |
| RULES_GUIDE.md | How to write a rule, and how to find out what it causes |
| EXPERIMENTS.md | What has been found, and the list of the experiments. Each one is in the folder of its module, with its reward and its model |
| TACTICS.md | The tactics of other games and of history, which rules make each of them pay, and whether it exists here |
| GAMES.md | Other strategy games, what they encourage, their smallest version here, and what they teach about balance |
| ROADMAP.md | What is still to do |

## Current state

The game, the servers, the replay viewer, the computer players, and the connection with the AI are complete. The topic of the moment is which rules and which rewards let advanced tactics emerge, and how to recognise them: the agreed steps are in ROADMAP.md, "Next steps". Do not start any training without the consent of the product owner.

- **Modules**: each version of the game is a folder of `modules/`, with its rules, options, properties of the units and of the players, looks, instructions, rewards, trained model, maps, recorded games and experiments. The default game is the module `standard`. The core (`src/`) knows no rule.
- **Server**: it is the authority, and its host decides all the options. It runs either in a browser tab (`server_cli.html`, for local play) or in Node.js (`server_cli.js`, for other computers and for the AI). People, trained AIs and any other program connect to it in the same way, and exchange only messages. The only exception is the training, which does not use the network.
- **Client**: `index.html` never loads the engine, nor anything else from `src/server/`. It keeps the standing orders, and it decides the path of the units.
- **Computer players**: `bots.js` sees and sends the same messages as any other player. The type `Trained` follows a trained model.
- **Replay viewer**: `replay.html` shows the recorded games, either as a whole or from the point of view of a player.
- **Rules**: the files `module.js` are the only place where the rules are written. They can be replaced during a game (`GameServer.updateModules`).
- **Training**: `python/minrts/` contains only the learning (independent PPO). The games are played by the JS engine, many at a time (`gameBatch.js`, through the option `training` of `server_cli.js`). The rewards are in the modules, next to the rules.
- **Laboratory**: `lab.js` tells in less than a minute what some rules cause, without any training: if they are fair, and which plans win on the maps of the modules. It also shows any round of a recorded game as text (`replay=<file> rounds=77-79`).
- **Exam**: `python -m minrts.exam` measures the strength and the habits of a trained model. All the models take the same one.
- **Recogniser**: `recogniser.py` watches a recorded game and tells which rounds are worth watching. It sees the whole map, so it never plays, and it never rewards the players.
- **Tests**: `tests/tests.html` (JS) and `pytest` (Python). Those of the rules and of the rewards are in the folder of each module.

### Known limitations
- **The trained model of the default game has seen the default map only**, always with three players. It learnt with `majority=false`, and before the last correction of the rules, which concerns a rare case. Its reward had a mistake too, which turned out to be useful (see experiment 15). Its units do not coordinate, so it is weak at finishing a game: the last enemy units run away. A shorter sight does not solve it (see experiment 6). See "Training" in ROADMAP.md.
- **The games live in the memory of the server**: closing it erases them all, by specification.

## Key design facts

- Hex grid with axial coordinates, toroidal topology.
- **The any-order principle**: all the units act at the same time, and a result happens only if enough of the possible orders of execution lead to it: more than half of them (the majority, by default), or all of them (the unanimity, `majority=false`). It is applied in a loop until all the intents of the round are resolved (`modules/standard/module.js`). See ARCHITECTURE.md §1.
- **Tuning of the rules** (`Round.tuning`): the values of the options of the module, such as `majority`. The host chooses them, and the recordings and the trainings write them down. See ARCHITECTURE.md §4.
- **The sight of a unit** is a number of steps (`Unit.sight`) and, in the module `blinkers`, some directions (`Unit.sightDirections`). The cells in sight are always calculated by `lookAround()` in `utils.js`, and by `Observer` in Python.
- **Zero-knowledge with fairness**: a player knows what its units can see, and what has stopped them, and nothing else. Even a blind unit sees, for one round, what it has hit. `GameEvent.getKnownEvents()` decides what each player is allowed to know, for both the live game and the replay viewer. The ghosts in the fog belong to the client. See ARCHITECTURE.md §1.
- Vanilla JS, zero external browser dependencies. On the Python side, only the training, the tests, the recogniser and `play.py --model` need something else (`numpy`, `torch`, `pytest`).
- Color-blind-friendly palette (Bang Wong). The names of the colours appear only in the `:root` block of `style.css`: any other CSS rule, and any JS code, must refer to semantics (`--color-neutral`, `is-neutral`) and never to actual colours. The classes belong to four separate families: see "CSS classes" in DESIGN.md.
- Starting cells are never holes: `Map` turns them into normal cells.
- The server resolves single-round commands only. The standing orders of a human player live in the client (`Order`), and `Pathfinder` plans the next steps so that friendly units never block each other (prioritized planning with a reservation table), but they attack the same enemy together.
- Preferences of the product owner: simple algorithms, better if they have a name and known implementations, and principled rules of the game rather than arbitrary numbers.
- A new rule, with its options, its properties and its rewards, needs no change outside its module, Python included. If it does, the core is missing something: see "What a module cannot do yet" in MODULES.md. It changes what a model should do, though: a model must be trained on the rules that it plays with.
- xoshiro128\*\* PRNG owned by `Game`, seeded via the option `seed` of the server. All randomness in game logic draws from it, including the emoticons. Each `Bot` has its own instance, whose seed is drawn from the one of the game.
- A remote player can be replaced by a `Bot` at any round (`ServerController.replacePlayer`): whoever resigns, whoever keeps the others waiting for longer than `maxWait`, or whoever the host decides. The others are not told.
- `BatchPlayer.observe()`, `Bot.getObservation()` and `python/minrts/observation.py` must always agree, and the tests compare them: a model only understands the encoding it was trained with. After any training, run `export_model.py` for its module.
- Observations are rotated to the player's local frame (crucial for self-play: without it, the agents only march in a straight line).
- Ownership is server-assigned and per-recipient swapped: each `Gamer` carries a `faction` (`self`/`first-enemy`/`second-enemy`/`neutral`, as seen by the first player), and `buildRoundResult` swaps it so that the recipient is always `self` and neutrals are always `neutral`. See ARCHITECTURE.md §1 and DESIGN.md "Factions".
- Default resource pattern is `Kaleido` (Snowflake placement + one randomly-chosen cell's full D6 orbit marked as a hole). The orbit is computed once via the shared `getSnowflakeSymmetryCoords(x, y)` helper (utils.js). Placement is seed-deterministic and guaranteed not to hole starting cells, not to hole the origin, and not to disconnect the map (`Map.areNonHoleCellsConnected`). Snowflake remains available via the option `pattern`.

## How the assistant should work in this project

See "Workflow" in CONTRIBUTING.md. Moreover:

- **Be direct**: no hedging or padding. Push back with reasoning when something is a bad idea, and propose what could improve the experience.
- **Refer to the code**: name the specific classes, methods, and lines.
- **Think about the edge cases**, especially conflict resolution, toroidal wrapping, coordinate transforms, and rotation of the players.
- **Look at the result**: for anything about the behaviour of an agent, record a game and review it in `replay.html`, or as text with `lab.js`. Passing the tests does not mean that the behaviour is correct.
- **Do not waste resources**: run only the tests related to the change, and ask before any training.
- **Keep everything in the folder of the project**: no stray files anywhere else.
