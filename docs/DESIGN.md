# DESIGN.md — UI/UX Design Reference

## Design philosophy

Minimalist, information-dense, zero-chrome. The UI is a command interface, not a video game. Minimal decorative elements, minimal gradients, minimal skeuomorphism - and only if they support intuition. Every pixel conveys game state. If an element doesn't help the player make decisions, it doesn't belong on screen.

Implications:
- No loading screens, splash screens, or title screens. The only exception is the choice of the server, because the game cannot start without one: three optional fields and a button, skipped when the URL tells already where the game is. Whoever arrives to a remote server for the first time sees it once, to choose a name.
- No transition animations between game states (round resolution animations are functional, not decorative — they communicate what happened).
- Text is data, not flavor. Labels say what they mean ("Round 12", not "The battle rages on...").
- Empty space is acceptable. An empty hex cell communicates "nothing here" without needing a texture.

---

## Style: light and dark

The board is a dim floor, and **the pieces are the only bright things on it**. The light has a meaning, so it is never a decoration:

- The pieces of the players glow. The neutral ones do not: they are dark stones with a silver rim, like a lamp that is off.
- The floor is lit by the pieces of the player. It is brightest below and next to them, dimmer where their sight ends, and dark in the fog.
- The selected pieces have a white ring, and a stronger glow.
- The copies of the cells beyond the edges of the map are the same as the originals, but faded.

**The size of a piece never changes, unless something has just happened to it.** The diameter is 80% of the cell: with smaller pieces the emoticons are hard to read, with larger ones a group of pieces becomes one mass. A piece that has just been selected rises for a moment, and then it goes back to its size.

**Whose piece it is comes before what it is.** Hence, the emoticons have only the shades of their own stone. For the same reason, the pool `unitEmojis` leaves out those that are too thin, those that cannot be recognised by their shape, and those that look like another one. The choice was made by looking at the emoticons of Apple: the other systems draw them differently.

**The signs around a piece tell what it does, and there are only two kinds of them:**

- A yellow dart shows what the piece is *about to do*. Nothing else on the board is yellow. It is just outside the piece, so that it covers neither the emoticon nor the ring.
- A faint sign shows what the piece has *just done*: if it moved, the light that it has left on the floor; if it captured or defended another piece, a light green arc; if it was stopped, a pale grey wall. The shapes are different too, so the colours are not essential (see "Event cues").

The first kind is known only for the pieces of the player. There is no room for both around the same piece, so its second sign fades after about a second. The signs of the other pieces stay until the next round, because they are all that the player can know about them. When the orders of all the players are shown (global replay, or cheat `ShowIntents`), the darts keep to the right, like cars on a road: otherwise, those of two pieces that attack each other would overlap.

The background is one large and faint grid, which fades near the board. It has no meaning, so it must be barely noticeable.

---

## Color system

### Palette: Bang Wong (color-blind-friendly)

The palette is [Bang Wong's 8-colour set](https://www.nature.com/articles/nmeth.1618), chosen because every pair remains distinguishable under deuteranopia and protanopia. Four roles use its colours as they are: the three factions of the players, and the orders. The remaining colours are kept in reserve for future UI elements.

The names of the colours exist in the `:root` block of `style.css` only. There, each colour is mapped to its meaning (`--color-self`, `--color-first-enemy`, `--color-neutral`, `--color-order`, `--color-gain`, `--color-loss`, and so on). Any other CSS rule, and any JavaScript code, refers to the meaning and never to the colour.

| Role | Name | Hex | Usage |
|---|---|---|---|
| Self | Sky blue | `#56B4E9` | The current player's own pieces (after the per-recipient swap, always this colour) |
| First enemy | Vermillion | `#D55E00` | The other competing player in a 2-player game, or the first other in a 3-player game |
| Second enemy | Reddish purple | `#CC79A7` | The third competing player in a 3-player game |
| Selection | White | `#FFFFFF` | Ring around the selected pieces, and selection box |
| Neutral | Silver | `#C0C0C0` | Rim of the neutral resource units, on a dark stone (the Passive "Resource" gamer). Never swapped. Not part of the Bang Wong palette. |
| Order | Yellow | `#F0E442` | What a piece is about to do, and nothing else on the board. Also the titles of the How To Play page |
| Worked | Light green | `#2FC79A` | A piece has just captured or defended the next one. The moves do not need it: their trail has the colour of the piece. It is a lighter shade of the bluish green of the palette, which is too dark for this floor |
| Stopped | Pale grey | `#D9D2C8` | The last order of a piece was denied. Also the empty cells that nobody could enter |
| Gain / loss | Sky blue / vermillion | `#56B4E9` / `#D55E00` | Change of the unit counter after a round with more / fewer units, and final banner. No change, no colour |
| Visible cells | Slate | `#606772` / `#59606A` / `#4A505A` | Below a piece of the player, next to one, and any other |
| Visited fog | Dark slate | `#2A2F36` | Cells out of sight that the player has seen in the past |
| Fog | Almost black | `#15191D` | Cells never seen |
| Background and holes | Night | `#0A0C0F` | Page and board. The holes look like missing tiles |

### Factions: server-assigned, per-recipient swapped

The server never mentions colours: it sends the **faction** of each unit (enum `Faction` in `utils.js`), and the stylesheet decides how each faction looks like. Every `Gamer` is assigned a faction at creation, as seen by the first player: the first competing player gets `self`, the second `first-enemy`, the third `second-enemy`, and the neutral resource gamer gets `neutral`. When building a `RoundResult` for a specific recipient, `serverSideController.buildRoundResult` applies a **per-recipient swap** (`swapFactionForRecipient`):

- If the unit is `neutral` → always `neutral`.
- If the unit has the same faction as the recipient → `self`.
- If the unit is `self` (i.e. it belongs to the first player) → the faction of the recipient.
- Otherwise → unchanged.

The net effect is that every client always sees its own pieces as `self`. The other competing players are shown as first and second enemy (consistently within a game), but the player behind "first enemy" cannot be inferred from the faction alone. Replays apply the same swap per perspective.

### Shadows
A small amount of 3D effects seem to have a beneficial effect and support the player's intuition about the game's rules.
- Pieces (convex stones, like those of the game of Go): highlight on the north-west, shade on the south-east
- Cells (shallow bowls): shade on the north-west (near rim), highlight on the south-east (opposite inner wall)

### Why this design

- **Self-centric framing**: human players and AI agents share the same "I am `self`" convention, so interface habits and training data transfer between seats.
- **Shared weights in self-play are still meaningful**: the agent always sees itself as `self` regardless of its seat's actual rotation, matching the existing local-frame observation rotation.
- **No seat-identity leak through factions**: a client inspecting its `RoundResult` cannot tell whether "first enemy" is p1 or p2 without additional out-of-band information.
- **Neutrals are visually distinct and fixed**: they are never swapped, because they are a shared resource pool rather than an opposing seat.

### Assignment rules

- Ownership determines colour. A unit's colour is always its owner's colour for this recipient.
- Selection state adds a visual modifier (white ring, stronger glow) but is only ever applied to own pieces.
- Fog of war replaces the look of a cell: a visible cell is a lit bowl, while a cell in the fog is dark and almost flat. It is lighter if the player has already seen it.

---

## Information hierarchy

What the player needs to see, in priority order:

1. **Unit positions and ownership** — who is where. This is the primary information layer. Units are labeled with their emoticon and rendered at full contrast. Ownership is encoded by color.

2. **Current commands/intents** — what will happen next. Direction arrows next to the units indicate pending commands. The arrow is the player's only feedback that a command was registered. Intents must be visually distinct from the results of the last round, which have their own signs, colours and shapes.

3. **Territory and fog of war** — what I can and can't see. Fog is a secondary information layer. The player should be able to glance at the board and immediately know their vision boundary. Fogged cells should be visually recessive but not invisible (the grid structure should remain visible through fog). The same applies to the ghosts in the fog: pale and still pieces, which remind the player of a neutral unit seen in the past, or reveal who has just converted a unit out of sight. See "Zero-knowledge with fairness" in ARCHITECTURE.md.

4. **Game state** — score, round number, play/pause status. This is peripheral information. It belongs in a stats bar, not on the board. The player should rarely need to look at it.

---

## Input model

### Current flow: selection → command → execute

1. **Select** units by dragging a box on the board, clicking individual units, or Ctrl+A for all (Cmd on a Mac).
2. **Command** via right-click (set direction toward click target), arrow keys (rotate direction), or right-clicking a specific unit (follow/chase).
3. **Execute** by pressing H (step one round), P or Space (toggle auto-play), or clicking the Play button.

### Keyboard shortcuts

| Key | Action |
|---|---|
| P, or Space | Toggle auto-play |
| H | Step one round |
| Ctrl+A, or Cmd+A on a Mac | Select all friendly units |
| Esc | Clear the selection. A click on an empty cell does the same |
| Arrow Up/Down | Set selected units to Hold |
| Arrow Left/Right | Rotate selected units' direction CCW/CW. Special case: if every selected friendly unit is currently on Hold, Left sets them all to NorthWest and Right sets them all to NorthEast (uniform marching direction), instead of rotating each from its own stale direction. |

### Settled choices

- **The button that starts a game** says what it is going to do: "Play locally" as long as there is no address of a server, "Connect" otherwise.
- **How To Play** is a separate page (`instructions.html` of the module), opened in a new tab by the button in the header.
- **Game over** is a banner in place of the stats in the header, never a pop-up: "You won · round N" in the colour of a gain, or "You were converted · round N" in the colour of a loss. The game stops for that player, and the button "New game" is highlighted.
- **Refreshing the page** resumes the game, as long as its server is running. The button "New game" is always in the header, and it starts a new one on the same server.
- **What the player has in this module**, such as its energy, follows the number of its pieces. If the module limits the orders, their number for the next round is there too, in the colour of a loss when they are too many.
- **The number of selected pieces** is not shown: it is not worth the space in the header.

---

## URL parameter configuration

The page of the game has only three parameters, listed in README.md: which server, which game, and whether to show the coordinates. The first two are added by the page itself, so that refreshing it resumes the game. Everything else is up to the server. Whoever opens an old link with the options of a game is told so.

---

## Server page

The server page (`server_cli.html`) is a tool rather than a part of the game, so it is plain: the options of the next games on the left, the running games and the terminal on the right. It never shows what happens inside a game, so that a player cannot learn anything from it.

Design rules:
- Each field and each button executes a command of the terminal, which is printed as if the host had written it. Hence the page teaches its own commands, and it can do nothing more than `server_cli.js`. The only exception is "Reload the rules": `server_cli.js` does it by itself, so there is no command for it. The result is printed anyway.
- The options are saved in the URL of the page, only when different from the default. The page can be refreshed, and added to the bookmarks.
- "Open a module" shows a list, with what each module changes, its instructions and some games to watch. A name alone in a field would not help to choose. The fields of the options follow the module.
- A wrong value is never accepted: the terminal explains why, and the field goes back to the previous one.
- The options apply to the next games. Only the cheats and the rules can be changed during a game.

The recorded games are listed below the others, as links to the replay viewer. The list is not there until something has been recorded.

A player that is waiting for somebody else can read it next to the number of the round. The late players can read it too, but only after a few seconds: when everybody is playing at the same pace, there is nothing to say.

The button "Resign" asks for a second click, within a few seconds. There is no pop-up, because the others may be playing in the meanwhile.

When the server disappears, the header of the game explains why, in place of the stats.

---

## Replay viewer

The replay viewer (`replay.html`) is a separate page that loads recorded game sessions. It is read-only — no commands, no game logic.

### Controls
The controls are in the same header as the game, with the same look. When there is nothing to watch yet, or when a file is not valid, a short text explains it in place of the board.

- **Timeline scrubber**: a round slider (range input) for random access to any round.
- **Playback controls**: play/pause, step forward, step back. The keys P and H work like in the game. Space and the left/right arrows do the same.
- **Speed control**: from "Slow" to "Fastest", which shows the rounds as fast as the browser can.
- **Units of each player**: their numbers have the colours of the factions, so they are also the legend of the board. If the players have something else in this module, such as some energy, it follows the number.

### Perspective
- **Player selector**: dropdown listing all players from the recording header.
- **Global view** (default): all units visible, no fog, global coordinates.
- **Per-player view**: applies fog of war (ghosts, visited cells and unknown holes included), translates to that player's local coordinate frame, shows the board as that player saw it.

### Rendering
- Reuses the CSS hex grid and class system from `style.css`, and the rendering helpers of `hexBoard.js` (shared visual identity, separate JS logic).
- The pieces have the same classes as in the game: see "CSS classes". The shared `playAnimation` helper in `hexBoard.js` works correctly whether the rounds are shown one by one, quickly, or out of order.
- Static state for scrubbing (jump to round), animated transitions for stepping.
- Intent arrows mirror index.html's behavior. In global view, and for the pieces of the selected player, they reflect the NEXT round's intent (what the units are about to do). Any other piece in a per-player view has no arrow: queued enemy intents are never shown. What it has just done is told by the sign of its outcome.
- Always shows the faction of each player — the global view shows the factions as seen by the first player, while the per-player view applies the same swap as the live game, so the selected player always sees itself as `self`.

### AI training review
The replay viewer is the primary tool for human review of AI training sessions. This imposes:
- Very fast playback (speed "Fastest").
- Round-level random access (the slider, not just step buttons).
- Ability to display all players' decisions simultaneously (global view + intent arrows).
- No additional tools required — the recording format and viewer are self-sufficient.

---

## Modules

A module can change how the pieces look, with its own stylesheet, which is loaded after `style.css`. The header shows its title, so that nobody confuses two versions of the game.

- **What it can use**: each piece has one attribute for each property of its unit, `data-property-<name>="<value>"`, and no attribute if there is no value. The variable `--module-cue` is an image painted on the stone, under the emoticon: usually a gradient, so that it follows the size of the piece.
- **What it must respect**: the colours of the factions, and the signs of the orders and of the events. They mean the same thing in all the modules.
- **In the module `facing`**, the direction of a piece is a white light inside its rim, because the arrow of its next order is just outside. The two are often different: a piece that must turn looks on one side, and it wants to go to the other.

---

## CSS classes

Four disjoint class families, never combined on a single responsibility:

1. **Static position state**: `is-piece`, `is-self`/`is-first-enemy`/`is-second-enemy`/`is-neutral` (faction), `is-friendly` (piece that can be selected, used by the selection query and selection CSS), `is-selected`, `is-ghost` (unit in the fog that the player knows something about), `is-visible`, `was-visited`, `is-near` (position lit by a piece of the player).
2. **Static direction arrow**: `arrow-<dir>` (six: a piece that holds has no arrow). Lives on the step element. Shows a piece's intended next move, only if the player knows it. The board has the class `is-two-way` when the orders of all the players are shown.
3. **Outcome of the last round**: `outcome-moved` / `outcome-captured` / `outcome-defended` / `outcome-stopped`, always together with `toward-<dir>`, and `was-<faction>` on a piece that has just changed owner. They live on the position element, set by `setOutcome`. With `is-brief` they fade after a while, because the piece shows its next order too.
4. **Transient event animations**: every class prefixed `anim-`, every class has a `@keyframes` rule of exactly the same name. `anim-move-<dir>` (six), `anim-bump-<dir>` (six: denied, or attacking or defending the next cell), `anim-denied`, `anim-contested`, `anim-spotted`, `anim-discovered`, `anim-converted`, `anim-selected`. Applied via `playAnimation(element, class)` which does remove → reflow → add so the animation restarts cleanly on every trigger. An `animationend` listener installed via `installAnimationEndCleanup(element)` removes any `anim-*` class on completion, so they never persist.

The modules do not add classes: the properties of a unit are attributes (`data-property-<name>`, set by `setProperties`), and only the stylesheet of the module knows them.

---

## Event cues

All the events, with their rules, their looks, and a picture of each, are in `modules/standard/events.html`. These are the reasons behind them:

- Each cue must explain something that has just happened: the purely decorative ones were rejected.
- The units that attack or defend bump towards the next cell, because they do not move either.
- The trail of a move is as wide as the piece. It is not a triangle, because that looks like an arrow.
- A piece that has withdrawn its action has no sign: it did what it could, and nobody stopped it.
- The arc of a defence is dimmer than the one of a capture, because nothing has changed on the board.
- The ring of a former neutral unit is dark, because a light one would look like a selection.
- The neutral units that come into sight have no cue, because there are too many and they are not a threat.
- The gains and the losses of units are in the header, because the player may have missed them on the board.

Rejected: the compass rose and the leaning units (right-click and the arrows do the same), the unit that almost falls into a hole (the units of the player already avoid the holes), the grey board during a pause (whoever plays one round at a time would always see it), the draw (this game has none), the green ally (it is a new game mode), and all the effects that explain nothing: the breathing pieces (the factions were out of phase, so one looked bigger than another), the flicker at the edge of the fog, the stripes on the borders, cells and borders that appear gradually, staggered moves and selections, shadows and highlights that shift.

---

## Lessons from RTS conventions

Kept minimal — this game is not trying to be StarCraft.

- **Minimap**: not needed. Players can resize their screen via browser.
- **Unit selection feedback**: selected units must be visually distinct from merely visible friendly units. They have a white ring and a stronger glow: the selection adds light, it never takes it away.
- **Command confirmation**: a brief visual cue when commands are submitted. The current round-resolution animation serves this purpose. No additional feedback needed.
- **No build queues, no tech trees, no resource gathering UI**: the game's mechanics don't require these. If they're ever added, the UI should remain information-dense (text lists, not graphical panels).
