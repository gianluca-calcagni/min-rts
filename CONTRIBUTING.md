# CONTRIBUTING.md

## Values (in priority order)

### 1. Clarity and readability

Code is written for humans first. It must be self-documenting with intention-revealing names.

- **Naming**: class names, method names, variable names, and enum values should explain *what they represent*, not how they're implemented. See the existing codebase for reference: `getClosestSelectableCell()`, `areNonHoleCellsConnected()`, `Intent.Outcome.Granted` — these are good names.
- **Comments**: each class, method and property says what it is for. Inside the code, use comments to explain *why*, not *what*: document the reasoning behind non-obvious decisions. Use section headers (`// METHODS //`, `// CONSTRUCTOR //`) to organize long classes. See the existing `domain.js` for the target style and density.
- **Structure**: each class has a clear section order: instance properties, static properties, constructor, static functions, instance methods. A long class can split its methods into more sections.
- **No cleverness**: prefer explicit logic over compact tricks. A readable `if/else` chain is better than a ternary chain that saves lines but costs comprehension.

### 2. Maintenance and simplicity

Less is more. Every line of code is a liability.

- **Minimal surface area**: do not add classes, methods, or parameters "in case they're needed later." Add them when they're needed.
- **Traceability**: when fixing a bug or making a significant change, include a comment with a date and brief explanation if the change is non-obvious. Example: `/* 2025-06-15: fixed off-by-one in toroidal wrapping for rhombus shape */`
- **No dead code**: do not leave commented-out code, unused functions, or empty placeholder classes. If something is planned but not implemented, document it in docs/ROADMAP.md and keep it out of the source.
- **Single responsibility**: each file, class, and method does one thing. If a method needs a comment like "first we do X, then we do Y, then we do Z" — it's three methods.

### 3. Security and isolation

Correctness through architecture, not through optimization.

- **One place for the rules**: the rules of the game, and the rewards of a training, are in the files `module.js` of the folder `modules/` only. No other file, in any language, can decide the outcome of an order, or how much it is worth.
- **The core does not know the modules**: nothing in `src/`, `styles/` or `python/` mentions a module by name, except for the default one. If a module needs something that the core does not have, add it to the core in a general form, so that any module can use it.
- **Client/server boundary**: the client and the server are separate programs, and only messages travel between them. The server must never trust what a client sends. No client code should ever load or reference server-side classes: a page of the player loads scripts from `src/shared/` and `src/client/` only. The same applies to the bots, although they run next to the server.
- **No optimization tricks**: performance comes from good data structures and algorithms, not from micro-optimizations. If something is slow, fix the architecture.
- **Chrome-only is acceptable**: we target Chrome. We do not use Chromium-only or WebKit-only APIs, but we also do not add polyfills or workarounds for other browsers.

---

## Code style

Follow the existing codebase conventions:

- `"use strict";` at the top of every JS file
- Classes use PascalCase: `Position`, `Board`, `Play`
- Methods and variables use camelCase: `getClosestSelectableCell`, `currentIntent`
- Enum-like objects use `Object.freeze()`: `static Type = Object.freeze({ ... })`
- Constants within enums use PascalCase: `Position.Type.Internal`, `Step.Direction.NorthEast`
- Private fields use `#` prefix: `#adjacentCells`, `#visibleCells`
- One-line section headers, without decorations: `// INSTANCE PROPERTIES //`, `// STATIC PROPERTIES //`, `// CONSTRUCTOR //`, `// FUNCTIONS //` (the static ones), `// METHODS //`
- Each class, function, method and property has a comment on its own line that says what it is for. The comments of classes, functions and methods end with `//`
- Inside a method, `// Do this //` introduces a block of code, while `/* … */` explains a decision or a value
- Spaces inside the parentheses that contain arguments: `getCell( x, y )`
- `===` rather than `==`, and `let` rather than `const` inside functions. `const` is for the scripts of the pages, such as `window.onload`
- `console.assert()` for preconditions on constructors and methods. They are for mistakes of the programmer: do not use them if an argument can be null, or if it comes from a player, since anybody can send anything to the server
- CSS variables in `:root` for all colors and dimensions
- No external dependencies (no npm, no build step, no framework)

The Python files follow PEP 8, with a docstring for each module, class and public function. Only the training needs external packages.

---

## Testing

### Approach

Automated tests cover the domain model, the rules, the server, the bots, and the parts of the client that do not need a mouse. The domain model (pure game logic) is the most critical and most testable part of the codebase: conflict resolution, coordinate math, toroidal wrapping, movement, conversion, fog of war.

Tests run as a standalone HTML file (`tests/tests.html`) that loads all the scripts of `src/` except `serverPage.js` and `webSocketServer.js`, executes assertions, and reports results in the browser. No test framework — just a minimal harness.

The Python tests (`python/tests/`, for pytest) cover the training and the programs that connect to a server. They start `server_cli.js`, so they also check the server in Node.js and its WebSockets. See "Running tests" in README.md.

### Test harness

For JavaScript, the file `tests/tests.js` contains:
- A few simple functions, such as `assert( condition, message )`, that count passes and failures
- Test functions grouped by class/concern
- A final report with all the failures

The rules and the rewards are tested in the file `tests.js` of their module, the default one included. It uses the functions of `tests/tests.js`, which is loaded before.

### What to test

**High priority** (conflict resolution — the most complex and bug-prone logic):
- Circular intent loops are denied
- Two units contesting the same empty cell: both denied
- One unit moving to an empty cell: granted
- Unit attacking enemy: conversion happens
- Unit attacking enemy that's also being attacked by a third player: both attacks denied
- Unit defending a friendly unit: defense blocks the attacker, and with the option `majority` it does not block two of them
- Cascading movements (A moves to B's cell, B moves away)
- All combinations of the above
- The any-order principle: on crowded random rounds, whoever holds each cell is what we get by trying all the orders, with both variants of the principle

**High priority** (coordinate math):
- `Compass.rotateByMultipleSextants()` for all 6 rotations
- `Compass.getSextant()` for all 6 sextants plus center
- `getCanonicalCoords()` wrapping in all directions for hexagon and rhombus
- `Cell.distanceFrom()` across the torus boundary
- `Cell.getAdjacentCells()` at the map boundary (wrapping)

**High priority** (coordinate translation):
- `globalToLocal` / `localToGlobal` round-trip identity
- Translation + rotation + mirror compose correctly, across the edges of the map too
- Toroidal wrapping under coordinate transform

**High priority** (what a trained player knows):
- The observations are the same in the training (`gameBatch.js`), in the bots (`bots.js`), and in the connected programs (`observation.py`)
- Each action moves a unit in the same direction for all of them
- Each reward belongs to the units that have earned it, and nobody is paid for a capture that did not happen

**Medium priority** (game mechanics):
- Unit visibility: `getVisibleCellsMap()` returns correct cells, respects holes and the sight chosen by the rules
- AI player types: each type produces expected behavior in simple scenarios
- Game server: many games at once, seats of the players, rounds with many players, resumed games, wrong messages
- Options and commands of the host: valid and invalid values
- Zero-knowledge with fairness: no message tells a player more than it is allowed to know
- Game over conditions: player wins when owning all units, loses when owning zero
- Snowflake / Kaleido resource placement: orbit symmetry (D6), correct count; for Kaleido also: no starting cells holed, origin not holed, map remains connected

### When to run tests

- Before any push
- After any change to the JavaScript files: `tests/tests.html`. The file `serverPage.js` has no tests, so check it by using the page of the server
- After any change to the Python files, to `gameBatch.js`, to `roundReview.js`, to the messages, or to the servers in Node.js (`server_cli.js`, `webSocketServer.js`, `nodeScripts.js`): the Python tests too
- After any change to a file `module.js`, to `src/lab/`, or to the maps: run `node lab.js` too, with that module. The example in docs/RULES_GUIDE.md must still have the outcome described there

---

## Workflow

Gianluca is the product owner: scope, priorities, and rules of the game are his decisions. The AI assistant works directly in the folder of the project.

### Git

- `main` is always a working game, and the work happens there
- One commit for each piece of work, with a message that says what has changed for whoever uses it
- The commits stay local. Only Gianluca decides when to push to GitHub

### Change process

1. **Agree**: choose an item of docs/ROADMAP.md. The assistant proposes the scope and the approach, and asks only what needs a decision of the product owner.
2. **Implement**: change the code, together with its tests, its comments, and the documents that describe it.
3. **Check**: the assistant runs the tests related to the change, and plays the game in the browser. If something was not checked, the assistant says it.
4. **Commit**: remove the item from docs/ROADMAP.md, and add the reason of any significant choice to "Decisions log" in docs/ARCHITECTURE.md.
5. **Accept**: Gianluca opens `tests/tests.html` to run all the tests, plays, and decides whether to push.

### What needs care

- The files `modules/*/model.js` are generated by `export_model.py`: never edit them by hand
- `LICENSE` and `assets/fonts/OFL.txt` are legal texts: never edit them
- `ppo_model.pt` of a module is the model of its players of type `Trained`: replace it only with a better one, together with `model.js`. `recogniser.pt` of the module `standard` has learnt from the games of its model, so train it again afterwards
- When the rules or the rewards of a module change, increase its `version`, and say in its README what happens to its model and to its recordings
- Git ignores `unpublished/`, the folder `trainings/` of each module, and the games that were recorded while playing (see "The folder" in docs/MODULES.md). Whatever is there exists on one computer only
- The pictures in `assets/` and in the modules must not contain the emoticons of Apple or Microsoft, which are protected by copyright. Use an open font, such as Noto Color Emoji

### Where each fact is

Each fact has one place, and the other documents refer to it:

| Fact | Place |
|---|---|
| How to install, play, host and train. Options, list of the files | README.md |
| How the programs work: messages, recordings, principles, reasons of the decisions | docs/ARCHITECTURE.md |
| Look, input, CSS classes | docs/DESIGN.md |
| What a module can contain | docs/MODULES.md |
| How to write a rule, how to read the reports, how to draw a map | docs/RULES_GUIDE.md |
| Rules, options, rewards, model and games of a module | README.md of the module |
| Events and their pictures | `modules/standard/events.html` |
| Results of an experiment | README.md of the experiment, in the folder `experiments/` of its module |
| What the experiments mean together, and how much to trust them | docs/EXPERIMENTS.md |
| Tactics of other games, and which rules cause them | docs/TACTICS.md |
| Other games, what they encourage, and what they teach about balance | docs/GAMES.md |
| What is still to do | docs/ROADMAP.md |
