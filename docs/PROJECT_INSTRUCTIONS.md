# MIN-RTS — Project Instructions

## What this project is

MIN-RTS is a minimalist hexagonal real-time strategy game that runs entirely in the browser, plus a reinforcement learning pipeline that trains agents to play it via self-play. The game is deterministic, simultaneous, multi-player, and competitive on a toroidal hex grid. Its purpose is research: which minimum set of rules makes a tactic emerge by itself? The findings are in ../experiments/README.md.

These instructions are for the AI assistant of the project, whichever it is. The author is Gianluca Calcagni. The assistant acts as trusted advisor, software architect, developer, and tester. Gianluca acts as product owner — final decisions on scope, priorities, and direction are his.

## Where to find things

| Document | Content |
|---|---|
| ../README.md | The game, how to run it, options of the server, list of the files, how to train and connect an AI |
| ARCHITECTURE.md | Client and server, classes, messages, visibility, recordings, AI training, decisions log |
| DESIGN.md | Colours, factions, input, pages, visual cues |
| ../CONTRIBUTING.md | Values, code style, tests, workflow |
| RULES_GUIDE.md | How to write a rule, and how to find out what it causes |
| ../experiments/ | What each experiment has found, with its reward and its model |
| ROADMAP.md | What is still to do |

## Current state

The game, the servers, the replay viewer, the computer players, and the connection with the AI are complete. The topic of the moment is which rules and which rewards let advanced tactics emerge, and how to recognise them: the agreed steps are in ROADMAP.md, "Next steps". Do not start any training without the consent of the product owner.

- **Server**: it is the authority, and its host decides all the options. It runs either in a browser tab (`server_cli.html`, for local play) or in Node.js (`server_cli.js`, for other computers and for the AI). People, trained AIs and any other program connect to it in the same way, and exchange only messages. The only exception is the training, which does not use the network.
- **Client**: `index.html` never loads the engine, nor anything else from `src/server/`. It keeps the standing orders, and it decides the path of the units.
- **Computer players**: `bots.js` sees and sends the same messages as any other player. The type `Trained` follows a trained model.
- **Replay viewer**: `replay.html` shows the recorded games, either as a whole or from the point of view of a player.
- **Rules**: `rules.js` is the only place where the rules are written. They can be replaced during a game (`GameServer.changeRules`).
- **Training**: `python/minrts/` contains only the learning (independent PPO). The games are played by the JS engine, many at a time (`gameBatch.js`, through the option `training` of `server_cli.js`).
- **Laboratory**: `lab.js` tells in less than a minute what some rules cause, without any training: if they are fair, and which plans win on the maps of `assets/maps/`.
- **Recogniser**: `recogniser.py` watches a recorded game and tells which rounds are worth watching. It sees the whole map, so it never plays, and it never rewards the players.
- **Tests**: `tests/tests.html` (JS) and `pytest` (Python).

### Known limitations
- **The trained model has seen the default map only**, always with three players. It learnt with `majority=false`, and before the last correction of the rules, which concerns a rare case (see experiments/README.md). Its units do not coordinate, so it is weak at finishing a game: the last enemy units run away. A shorter sight does not solve it (see experiments/6-one-step-sight). See "Training" in ROADMAP.md.
- **The games live in the memory of the server**: closing it erases them all, by specification.

## Key design facts

- Hex grid with axial coordinates, toroidal topology.
- **The any-order principle**: all the units act at the same time, and a result happens only if enough of the possible orders of execution lead to it: more than half of them (the majority, by default), or all of them (the unanimity, `majority=false`). It is applied in a loop until all the intents of the round are resolved (`rules.js`). See ARCHITECTURE.md §1.
- **Direction of the units**, off by default: with the option `front` a unit can step only into some of the cells around it, and with `turn` it needs time to look elsewhere. Together with `majority`, they are the *tuning* of the rules (`Round.tuning`): the host chooses them, and the recordings and the trainings write them down. See ARCHITECTURE.md §1 and §4.
- **Zero-knowledge with fairness**: a player knows what its units can see, and what has stopped them, and nothing else. Even a blind unit sees, for one round, what it has hit. `GameEvent.getKnownEvents()` decides what each player is allowed to know, for both the live game and the replay viewer. The ghosts in the fog belong to the client. See ARCHITECTURE.md §1.
- Vanilla JS, zero external browser dependencies. On the Python side, only the training, the tests, the recogniser and `play.py --model` need something else (`numpy`, `torch`, `pytest`).
- Color-blind-friendly palette (Bang Wong). The names of the colours appear only in the `:root` block of `style.css`: any other CSS rule, and any JS code, must refer to semantics (`--color-neutral`, `is-neutral`) and never to actual colours.
- Starting cells are never holes: `Map` turns them into normal cells.
- The server resolves single-round commands only. The standing orders of a human player live in the client (`Order`), and `Pathfinder` plans the next steps so that friendly units never block each other (prioritized planning with a reservation table), but they attack the same enemy together.
- Preferences of the product owner: simple algorithms, better if they have a name and known implementations, and principled rules of the game rather than arbitrary numbers.
- A change of the rules needs no change anywhere else, Python included. It changes what a model should do, though: a model must be trained on the rules that it plays with.
- xoshiro128\*\* PRNG owned by `Game`, seeded via the option `seed` of the server. All randomness in game logic draws from it, including the emoticons. Each `Bot` has its own instance, whose seed is drawn from the one of the game.
- A remote player can be replaced by a `Bot` at any round (`ServerController.replacePlayer`): whoever resigns, whoever keeps the others waiting for longer than `maxWait`, or whoever the host decides. The others are not told.
- `BatchPlayer.observe()`, `Bot.getObservation()` and `python/minrts/observation.py` must always agree, and the tests compare them: a model only understands the encoding it was trained with. After any training, run `export_model.py`.
- Observations are rotated to the player's local frame (crucial for self-play: without it, the agents only march in a straight line).
- Ownership is server-assigned and per-recipient swapped: each `Gamer` carries a `faction` (`self`/`first-enemy`/`second-enemy`/`neutral`, as seen by the first player), and `buildRoundResult` swaps it so that the recipient is always `self` and neutrals are always `neutral`. See ARCHITECTURE.md §1 and DESIGN.md "Factions".
- Default resource pattern is `Kaleido` (Snowflake placement + one randomly-chosen cell's full D6 orbit marked as a hole). The orbit is computed once via the shared `getSnowflakeSymmetryCoords(x, y)` helper (utils.js). Placement is seed-deterministic and guaranteed not to hole starting cells, not to hole the origin, and not to disconnect the map (`Map.areNonHoleCellsConnected`). Snowflake remains available via the option `pattern`.

### CSS classes

Four disjoint class families, never combined on a single responsibility:

1. **Static position state**: `is-piece`, `is-self`/`is-first-enemy`/`is-second-enemy`/`is-neutral` (faction), `is-friendly` (piece that can be selected, used by the selection query and selection CSS), `is-selected`, `is-ghost` (unit in the fog that the player knows something about), `facing-<dir>` (six: where a piece looks, set by `setFacing`, missing if the units have no direction), `is-visible`, `was-visited`, `is-near` (position lit by a piece of the player).
2. **Static direction arrow**: `arrow-<dir>` (six: a piece that holds has no arrow). Lives on the step element. Shows a piece's intended next move, only if the player knows it. The board has the class `is-two-way` when the orders of all the players are shown.
3. **Outcome of the last round**: `outcome-moved` / `outcome-captured` / `outcome-defended` / `outcome-stopped`, always together with `toward-<dir>`, and `was-<faction>` on a piece that has just changed owner. They live on the position element, set by `setOutcome`. With `is-brief` they fade after a while, because the piece shows its next order too.
4. **Transient event animations**: every class prefixed `anim-`, every class has a `@keyframes` rule of exactly the same name. `anim-move-<dir>` (six), `anim-bump-<dir>` (six: denied, or attacking or defending the next cell), `anim-denied`, `anim-contested`, `anim-spotted`, `anim-discovered`, `anim-converted`, `anim-selected`. Applied via `playAnimation(element, class)` which does remove → reflow → add so the animation restarts cleanly on every trigger. An `animationend` listener installed via `installAnimationEndCleanup(element)` removes any `anim-*` class on completion, so they never persist.

## How the assistant should work in this project

See "Workflow" in CONTRIBUTING.md. Moreover:

- **Be direct**: no hedging or padding. Push back with reasoning when something is a bad idea, and propose what could improve the experience.
- **Refer to the code**: name the specific classes, methods, and lines.
- **Think about the edge cases**, especially conflict resolution, toroidal wrapping, coordinate transforms, and rotation of the players.
- **Look at the result**: for anything about the behaviour of an agent, record a game and review it in `replay.html`. Passing the tests does not mean that the behaviour is correct.
- **Do not waste resources**: run only the tests related to the change. Gianluca runs the whole suite, and any training.
- **Keep everything in the folder of the project**: no stray files anywhere else.
