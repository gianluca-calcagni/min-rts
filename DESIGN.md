# DESIGN.md — UI/UX Design Reference

## Design philosophy

Minimalist, information-dense, zero-chrome. The UI is a command interface, not a video game. Minimal decorative elements, minimal gradients, minimal skeuomorphism - and only if they support intuition. Every pixel conveys game state. If an element doesn't help the player make decisions, it doesn't belong on screen.

Implications:
- No loading screens, splash screens, or title screens. The only exception is the choice of the server, because the game cannot start without one: three optional fields and a button, skipped when the URL tells already where the game is. Whoever arrives to a remote server for the first time sees it once, to choose a name.
- No transition animations between game states (round resolution animations are functional, not decorative — they communicate what happened).
- Text is data, not flavor. Labels say what they mean ("Round 12", not "The battle rages on...").
- Empty space is acceptable. An empty hex cell communicates "nothing here" without needing a texture.

---

## Color system

### Palette: Bang Wong (color-blind-friendly)

The palette is [Bang Wong's 8-colour set](https://www.nature.com/articles/nmeth.1618), chosen because every pair remains distinguishable under deuteranopia and protanopia. Five roles consume specific palette slots; the remaining slots are kept in reserve for future UI elements.

The names of the colours exist in the `:root` block of `style.css` only. There, each colour is mapped to its meaning (`--color-self`, `--color-first-enemy`, `--color-neutral`, `--color-order`, `--color-gain`, `--color-loss`, and so on). Any other CSS rule, and any JavaScript code, refers to the meaning and never to the colour.

| Role | Name | Hex | Usage |
|---|---|---|---|
| Self | Sky blue | `#56B4E9` | The current player's own pieces (after the per-recipient swap, always this colour) |
| Self, selected | Saturated blue | `#0072B2` | Currently selected friendly units |
| First enemy | Vermillion | `#D55E00` | The other competing player in a 2-player game, or the first other in a 3-player game |
| Second enemy | Reddish purple | `#CC79A7` | The third competing player in a 3-player game |
| Neutral | Silver | `#C0C0C0` | Neutral resource units (the Passive "Resource" gamer). Never swapped. Not part of the Bang Wong palette. |
| Ally | Bluish green | `#009E73` | Reserved for allied players. Not implemented yet. |
| Order | Yellow | `#F0E442` | Committed orders: direction arrows, contested cells, selection box |
| Gain / loss | Sky blue / vermillion | `#56B4E9` / `#D55E00` | Unit counter after a round with more / fewer units, and final banner. No change, no colour |
| Fog | Dark greys | `#303030` / `#404040` | Cells never seen. Two shades, on alternate columns |
| Visited fog | Middle greys | `#696969` / `#787878` | Cells out of sight that the player has seen in the past |
| Background | Black | `#000000` | Page and board |
| Hole | Black | `#000000` | Impassable cells: they look like missing tiles |

### Factions: server-assigned, per-recipient swapped

The server never mentions colours: it sends the **faction** of each unit (enum `Faction` in `utils.js`), and the stylesheet decides how each faction looks like. Every `Gamer` is assigned a faction at creation, as seen by the first player: the first competing player gets `self`, the second `first-enemy`, the third `second-enemy`, and the neutral resource gamer gets `neutral`. When building a `RoundResult` for a specific recipient, `serverSideController.buildRoundResult` applies a **per-recipient swap** (`swapFactionForRecipient`):

- If the unit is `neutral` → always `neutral`.
- If the unit has the same faction as the recipient → `self`.
- If the unit is `self` (i.e. it belongs to the first player) → the faction of the recipient.
- Otherwise → unchanged.

The net effect is that every client always sees its own pieces as `self`. The other competing players are shown as first and second enemy (consistently within a game), but the player behind "first enemy" cannot be inferred from the faction alone. Replays apply the same swap per perspective.

### Shadows
A small amount of 3D effects seem to have a beneficial effect and support the player's intuition about the game's rules.
- Pieces (convex spheres): highlight 34% 28% NW (north-west), shadow 66% 72% SE (south-east)
- Empty cells (concave bowls): shadow NW (near rim), highlight SE (opposite inner wall)

### Why this design

- **Self-centric framing**: human players and AI agents share the same "I am `self`" convention, so interface habits and training data transfer between seats.
- **Shared weights in self-play are still meaningful**: the agent always sees itself as `self` regardless of its seat's actual rotation, matching the existing local-frame observation rotation.
- **No seat-identity leak through factions**: a client inspecting its `RoundResult` cannot tell whether "first enemy" is p1 or p2 without additional out-of-band information.
- **Neutrals are visually distinct and fixed**: they are never swapped, because they are a shared resource pool rather than an opposing seat.

### Assignment rules

- Ownership determines colour. A unit's colour is always its owner's colour for this recipient.
- Selection state adds a visual modifier (darker blue, cell-behind-highlight) but is only ever applied to own pieces.
- Fog of war replaces the look of a cell: a visible cell is a lit bowl, while a cell in the fog is flat and grey. It is lighter if the player has already seen it.

---

## Information hierarchy

What the player needs to see, in priority order:

1. **Unit positions and ownership** — who is where. This is the primary information layer. Units are labeled with their emoticon and rendered at full contrast. Ownership is encoded by color.

2. **Current commands/intents** — what will happen next. Direction arrows on units indicate pending commands. The arrow is the player's only feedback that a command was registered. Intents must be visually distinct from movement results.

3. **Territory and fog of war** — what I can and can't see. Fog is a secondary information layer. The player should be able to glance at the board and immediately know their vision boundary. Fogged cells should be visually recessive but not invisible (the grid structure should remain visible through fog). The same applies to the ghosts in the fog: pale and still pieces, which remind the player of a neutral unit seen in the past, or reveal who has just converted a unit out of sight. See "Principled visibility" in ARCHITECTURE.md.

4. **Game state** — score, round number, play/pause status. This is peripheral information. It belongs in a stats bar, not on the board. The player should rarely need to look at it.

---

## Input model

### Current flow: selection → command → execute

1. **Select** units by dragging a box on the board, clicking individual units, or Ctrl+A for all.
2. **Command** via right-click (set direction toward click target), arrow keys (rotate direction), or right-clicking a specific unit (follow/chase).
3. **Execute** by pressing H (step one round), P (toggle auto-play), or clicking the Play button.

### Keyboard shortcuts

| Key | Action |
|---|---|
| P | Toggle auto-play |
| H | Step one round |
| Ctrl+A | Select all friendly units |
| Esc | Clear the selection. A click on an empty cell does the same |
| Arrow Up/Down | Set selected units to Hold |
| Arrow Left/Right | Rotate selected units' direction CCW/CW. Special case: if every selected friendly unit is currently on Hold, Left sets them all to NorthWest and Right sets them all to NorthEast (uniform marching direction), instead of rotating each from its own stale direction. |

### Settled choices

- **How To Play** is a separate page (`instructions.html`), opened in a new tab by the button in the header.
- **Game over** is a banner in place of the stats in the header, never a pop-up: "You won · round N" in the colour of a gain, or "You were converted · round N" in the colour of a loss. The game stops for that player, and the button "New game" is highlighted.
- **Refreshing the page** resumes the game, as long as its server is running. The button "New game" is always in the header, and it starts a new one on the same server.
- **The number of selected pieces** is not shown: it is not worth the space in the header.

---

## URL parameter configuration

The page of the game has only three parameters, listed in README.md: which server, which game, and whether to show the coordinates. The first two are added by the page itself, so that refreshing it resumes the game. Everything else is up to the server. Whoever opens an old link with the options of a game is told so.

---

## Server page

The server page (`server_cli.html`) is a tool rather than a part of the game, so it is plain: the options of the next games on the left, the running games and the terminal on the right. It never shows what happens inside a game, so that a player cannot learn anything from it.

Design rules:
- Each field and each button executes a command of the terminal, which is printed as if the host had written it. Hence the page teaches its own commands, and it can do nothing more than `server_cli.js`.
- The options are saved in the URL of the page, only when different from the default. The page can be refreshed, and added to the bookmarks.
- A wrong value is never accepted: the terminal explains why, and the field goes back to the previous one.
- The options apply to the next games. Only the cheats can be changed during a game.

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
- **Units of each player**: their numbers have the colours of the factions, so they are also the legend of the board.

### Perspective
- **Player selector**: dropdown listing all players from the recording header.
- **Global view** (default): all units visible, no fog, global coordinates.
- **Per-player view**: applies fog of war (ghosts, visited cells and unknown holes included), translates to that player's local coordinate frame, shows the board as that player saw it.

### Rendering
- Reuses the CSS hex grid and class system from `style.css`, and the rendering helpers of `hexBoard.js` (shared visual identity, separate JS logic).
- Three disjoint CSS class families: static position state (`is-piece`, `is-self`/`is-first-enemy`/`is-second-enemy`/`is-neutral` faction, `is-friendly` marker for the pieces that can be selected, `is-selected`), static direction arrow (`arrow-<dir>`), transient event animations (`anim-*`). Applied via the shared `playAnimation` helper in `hexBoard.js` — works correctly regardless of render cadence (scrubbing, fast playback, manual step).
- Static state for scrubbing (jump to round), animated transitions for stepping.
- Intent arrows mirror index.html's behavior. In global view, and for the pieces of the selected player, they reflect the NEXT round's intent (what the units are about to do). For any other piece in a per-player view, they reflect the intent that was just resolved: queued enemy intents are never shown.
- Always shows the faction of each player — the global view shows the factions as seen by the first player, while the per-player view applies the same swap as the live game, so the selected player always sees itself as `self`.

### AI training review
The replay viewer is the primary tool for human review of AI training sessions. This imposes:
- Very fast playback (speed "Fastest").
- Round-level random access (the slider, not just step buttons).
- Ability to display all players' decisions simultaneously (global view + intent arrows).
- No additional tools required — the recording format and viewer are self-sufficient.

---

## Event cues

Each cue must explain something that has just happened: the purely decorative ones were rejected.

| What happened | Cue |
|---|---|
| A unit moves | It slides from the previous cell |
| A unit is denied | It bumps towards the next cell, which flashes if it is empty |
| A unit attacks or defends the next cell | It bumps towards that cell, because it does not move either |
| A unit is captured | It flashes with the colours of both players |
| An enemy comes into sight | Its cell flashes with its colour. The neutral units do not, because there are too many and they are not a threat |
| A hole is discovered | The floor falls into it |
| The player gains or loses units | The counter in the header changes colour |

Rejected: the compass rose and the leaning units (right-click and the arrows do the same), the unit that almost falls into a hole (the units of the player already avoid the holes), the grey board during a pause (whoever plays one round at a time would always see it), the draw (this game has none), the green ally (it is a new game mode), and all the effects that explain nothing: cells and borders that appear gradually, staggered moves and selections, shadows and highlights that shift.

---

## Lessons from RTS conventions

Kept minimal — this game is not trying to be StarCraft.

- **Minimap**: not needed. Players can resize their screen via browser.
- **Unit selection feedback**: selected units must be visually distinct from merely visible friendly units. The current blue highlight works but could be improved with a selection ring or brighter saturation.
- **Command confirmation**: a brief visual cue when commands are submitted. The current round-resolution animation serves this purpose. No additional feedback needed.
- **No build queues, no tech trees, no resource gathering UI**: the game's mechanics don't require these. If they're ever added, the UI should remain information-dense (text lists, not graphical panels).
