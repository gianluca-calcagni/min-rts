# RULES_GUIDE.md

How to invent a rule and find out what it causes. This guide is for language models, and for anybody else who has never seen the project: nothing else has to be read first.

The research question is: **which minimum set of rules makes a tactic emerge by itself?** You contribute by changing the rules, not by playing.

## The loop

1. **Invent** a rule, as small as possible.
2. **Predict** its effects, and write the prediction down before running anything: which line of the report will change, in which direction, and why.
3. **Run** the laboratory. It takes less than a minute for two sets of rules, and nobody has to be trained:
   ```
   node lab.js rules=myRules.js
   ```
4. **Compare** the report with the prediction. A wrong prediction is the most interesting outcome: find out why, by watching a game or by changing one thing at a time.
5. **Report** the rule, the prediction, the outcome, and what is still unknown.

You need Node.js and no other package. If it is not installed, see "What to install" in README.md.

## The game in one minute

- The map is made of hexagonal cells, and it has no borders: whoever leaves from one side comes back from the other. Some cells are holes, and nobody can enter them.
- Each cell hosts one unit at most. Each unit belongs to a player, or it is neutral.
- At each round, each unit chooses one of seven things: hold, or step into one of the six cells next to it. All the units act at the same time.
- What a step means depends on who is in the target cell: nobody (**move**), a unit of somebody else (**attack**, to capture it), or a friend (**defence**).
- A player loses with no units left, and wins when it owns all of them.

The standard rules follow **the any-order principle**: imagine the units acting in every possible order, first come, first served. A result happens only if enough orders lead to it, otherwise nothing changes. The option `majority` decides how many are enough: more than half (`true`, the default), or all of them (`false`). So:
- a unit sees two steps away, and holes block the view
- a unit that steps away avoids any attack, unless somebody else steps into the same cell: in that case nobody moves, and it can be captured
- a unit is captured if its attackers are more than its defenders and the rival attackers together. With `majority=false`, one defender or one rival is enough to save it, however many units attack it
- a defender that is captured in the same round does not count
- the units can have a direction, with the option `front`: then they step only ahead, and they spend a round to turn. By default they have none
- three or more units that step into each other in a circle, or two that swap places, are all stopped.

## How to write a rule

Copy `src/server/rules.js` and change the copy. The file must define `gameRules`, a list with one `Sight` (see "How far the units see") and some `Rule`, which are applied in that order at each round. Each rule receives the round, and it decides some of the intents that are still pending:

| What you can use | Meaning |
|---|---|
| `round.intents` | Map from the ID of a unit to its intent. Each unit has one |
| `round.roundNumber` | Number of the round |
| `round.tuning` | The options `majority`, `front` and `turn`, described in README.md. A rule can ignore them, but then they have no effect |
| `unit.direction` | Where the unit looks, or `null`. With `unit.isInFront( cell )`, `unit.getTurnsTowards( cell )` and `unit.turn( number )` a rule can use it and change it: see the rule `Facing` |
| `intent.unit` | The unit. `unit.currentPlayer` is its owner, `unit.currentCell` is its cell **now**: earlier rules may have moved it |
| `intent.currentCell` | The cell of the unit before the round |
| `intent.step.nextCell` | The cell where it wants to go: its own one, if it holds |
| `cell.currentUnit`, `cell.isHole`, `cell.getAdjacentCells()` | Who is in a cell now, if it is a hole, and the six cells around it |
| `cell.distanceFrom( otherCell )` | Number of steps, ignoring the holes |
| `intent.outcome` | `Intent.Outcome.Pending`, `Granted` or `Denied` |
| `intent.granted()` | Does what the unit wants: it moves, it captures, or it defends |
| `intent.deniedBy( reason )` | Stops the unit. The reasons are in `Intent.DenyReason`, such as `MovementBlock` and `ConversionBlock` |

Two constraints are enforced:
- at the end of the list no intent can be left pending
- the rules must end. They are refused after 5 seconds.

One is only a preference: the rules should be **fair**. The laboratory reports whether they are, and it never refuses them. An unfair rule can still be a good experiment, but a fair one makes the finding more robust: whatever happens cannot be due to a lucky seat or to a special direction. To stay fair, look at all the intents first, and only then change something. Do not decide about a unit while the fate of whoever steps into it is unknown. Use neither `Math.random()`, nor the names of the directions, nor "the first one of the list".

## How far the units see

The list has exactly one `Sight`. Its function receives a unit and what it has just done, and it gets how many steps away the unit can see from now on: 0, 1, 2, and so on. The intent is `null` when there is nothing to tell: at the start of the game, or if the unit has just been captured. In this example, whoever stands still sees farther than whoever moves:

```js
new Sight( "Watchers", function( unit, intent ) {
    return !intent || intent.action === Intent.Action.Hold ? 3 : 1;
} ),
```

Whatever the number is:
- holes block the view, but a unit always knows the holes next to it
- a unit that has been stopped sees who did it for one round, even if it cannot see that far. This is why 0 is an interesting number: each step becomes a question, and whoever stops a unit reveals itself
- the model `Trained` cannot use more than two steps, because its input has no room for more.

What some of these numbers cause is described in [experiments/5-short-sight](../experiments/5-short-sight/README.md), and what happens when the players learn to live with one step is in [experiments/6-one-step-sight](../experiments/6-one-step-sight/README.md).

## Tuning without writing anything

Some numbers of the standard rules are options, so the quickest experiment is one line: `node lab.js front=3` compares the standard rules with the same ones, but with units that can only step ahead. The options are `majority`, `front` and `turn`, and they can be combined.

## An example

This example starts from the variant `majority=false`, where a single defender stops everybody. With the majority it would change almost nothing, because two attackers already beat one defender.

**Rule**: a unit attacked by two free units of the same player cannot be defended. "Free" means that nobody is stepping into them. In the copy of `rules.js`, add this before `new Rule( "Attacks", …`:

```js
new Rule( "Outnumbered", function( round ) {
    // Find who is targeted by whom, before changing anything //
    let targetIdToIntents = {};
    for ( let intent of Object.values( round.intents ) ) {
        let target = intent.step.nextCell.currentUnit;
        if ( intent.outcome === Intent.Outcome.Pending && target && target !== intent.unit ) ( targetIdToIntents[ target.id ] ||= [] ).push( intent );
    }

    // Choose the attacks that cannot be stopped //
    let successes = Object.values( targetIdToIntents ).flatMap( function( intents ) {
        let target = intents[ 0 ].step.nextCell.currentUnit;
        let freeAttacks = intents.filter( function( intent ) { return intent.unit.currentPlayer !== target.currentPlayer && !targetIdToIntents[ intent.unit.id ]; } );
        let players = new Set( freeAttacks.map( function( intent ) { return intent.unit.currentPlayer; } ) );
        return players.size === 1 && freeAttacks.length > 1 ? [ { attacks: freeAttacks, others: intents.filter( function( intent ) { return !freeAttacks.includes( intent ); } ) } ] : [];
    } );
    successes.forEach( function( { attacks, others } ) {
        others.forEach( function( intent ) { intent.deniedBy( Intent.DenyReason.ConversionBlock ); } );
        attacks.forEach( function( intent ) { intent.granted(); } );
    } );
} ),
```

Run it with `node lab.js rules=myRules.js majority=false`: the option applies to both columns of the report.

**Prediction**: a gate cannot be held anymore, because two units fit in front of it. On open ground, chasing a lone unit is as hard as before, because nobody defends it.

**Outcome**:

| Line of the report | Standard, `majority=false` | With `Outnumbered` |
|---|---|---|
| Fairness | All yes | All yes |
| Map `chokepoint`, A `Rush`, B `Guard` | A never wins, and the gate resists in 58 rounds out of 60 | A always wins, after about 6 rounds |
| Map `chokepoint`, A `Surround`, B `Guard` | A never wins | No difference |
| Map `pin`, A `Rush`, B `Guard` | A always wins, after about 14 rounds | A always wins, after about 5 rounds |
| Map `pincer` | | No difference |

The prediction was right, with one surprise: `Surround` still fails at the gate. That plan sends only one unit to attack and the others around, but there is no way around a gate. So the rule does not make every kind of coordination better, only the attacks from the same side.

## How to read the report

**Fairness.** The same random games are played twice, the second time with a change: other seats, a rotated map, and so on. "NO, in 12 games out of 40" means that in 12 of them the change made a difference.

**Maps.** Each one is designed for one question. The team A tries one plan after the other against each plan of B:

| Plan | What the team does |
|---|---|
| `Hold` | Nothing |
| `Flee` | Each unit steps away from the rivals that it sees |
| `Rush` | Each unit takes the shortest way to the closest rival, and attacks it |
| `Surround` | One unit attacks each rival, the others close the ways out and go around |
| `Guard` | Nobody goes anywhere, but each unit defends the friends in danger |
| `Trained`, `Hunter`, `Aggressive`, … | One of the computer players of the game (see README.md) |

The units of a scripted team share what they see, and at the start they know where all the others are. If coordination pays, `Surround` does better than `Rush`: the difference between the two is what a model could gain by learning the tactic. Without a difference, do not expect any model to learn it.

**Tactics.** The report counts how many times each of these occurred, on average in each game:

| Tactic | What happened |
|---|---|
| `pincer` | A unit was captured while it was stepping away, because a friend of its attacker was stepping into the same cell |
| `flank` | A unit was captured by somebody who was not in front of it, so it could not attack back. Only with the option `front` |
| `pin` | A unit was captured although some friends were defending it, because all of them were under attack |
| `breach` | A unit was captured although a friend was defending it, and nobody was attacking the friend. For example, the two friends were stepping into each other, or the defence was not enough |
| `defence` | A unit was under attack, and a friend was defending it. It was not captured |
| `chokepoint` | Same as `defence`, in a cell where the holes divide the ways out into separate groups |

They describe what happened, not what the players had in mind: in a crowded battle, many pincers happen by chance.

**Whole games.** Three equal computer players on the usual maps. They tell whether the games still end, who wins them, and how violent they are.

**What the report cannot tell you:**
- the players do not adapt to your rule. If a new tactic is needed to exploit it, the report does not show it: only a training does. The opposite happens too: with a sight of one step the games seemed to end, until the players learnt how to live with it
- the model `Trained` has learnt with `majority=false` and two steps of sight
- with 40 games for each line, a difference of less than 20 points can be chance. Use `games=200` on one map to be sure.

## How to look closer

- **Try one map only**: `node lab.js rules=myRules.js map=assets/maps/pin.txt games=200`
- **Watch the games**: add `recordings=recordings/lab`, then open a file of that folder with `replay.html`
- **List the tactics of a recording**, round by round: `node lab.js replay=recordings/lab/<name of the file>`. The four games in `assets/replays/` are older: they do not say what the captured units wanted to do, so their pincers cannot be found.

## How to draw a map

A map is a text file, such as those in `assets/maps/`. Four lines describe it, and the rest is a drawing:

```
question: Can a lone unit escape from two?
plans of A: Surround, Rush
plans of B: Flee, Trained
rounds: 60

    . . # .
   . . . . .
  . A . . . .
 . . . B . . .
  . A . . . .
   . . . . .
    . # . .
```

- `.` is an empty cell, `#` is a hole, `A` and `B` are the units of the two teams, `n` is a neutral unit
- the drawing is a hexagon: the first row has as many cells as its side, and each row has one cell more than the previous one until the middle
- the map has no borders, so to close it you must draw holes all around.

A good map answers one question, and at least two plans should end differently on it.

## Ideas to try

More rules, ready to be tried and changed, are in [experiments/7-ideas-for-rules](../experiments/7-ideas-for-rules/README.md). Nobody knows the answers to these questions yet:
- Which is the smallest change that makes staying together worse than spreading out?
- The last units run away forever, even with a short sight. With `front=1` they manage to less often. Is there a rule that stops them, also after they have learnt it?
- Which sight makes it convenient to send a scout, or to wait in ambush behind a hole?
- With which rule is it better to wait than to attack first?
- Can a tactic pay only when at least four units cooperate?
- What if a captured unit needs a round before it can act?
