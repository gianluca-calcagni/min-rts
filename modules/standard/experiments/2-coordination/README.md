# 2. Coordination

*2026-12-29. Tests without any training.*

## Question
The baseline does not cooperate. Is it because the rules do not reward cooperation, because the units see too little, or because of the training?

## Wanted behaviour
None: scripted teams play, and we measure if cooperating is convenient. If it were not, no model would have a reason to learn it.

## Reward
None, because nobody learns.

## What emerged

**Hunts.** A few hunters against one lone unit that follows the baseline: 60 hunts for each cell of the table, up to 200 rounds, on the default map without neutral units.

| Hunters | Caught by 2 | Caught by 3 | Caught by 6 |
|---|---|---|---|
| Scripted team: one attacks, the others close the ways out | 21 | 52 | 60 |
| The same, but each hunter knows only what it sees | 13 | 37 | 51 |
| Everybody runs towards the prey | 1 | 0 | 2 |
| Baseline | 0 | 0 | 0 |

**Maps with a purpose.** The laboratory repeats a similar comparison on the maps of the module `standard`, 40 games for each line. The prey flees from whoever it sees:

| Map | Closing the ways out | Just chasing |
|---|---|---|
| `pincer`: open ground, four hunters around | 50% | 15% |
| `funnel`: a dead end, two hunters | 75% | 35% |

**Holding a gate pays too.** On the map `chokepoint`, three units that defend a gate stop six scripted attackers for all the 60 rounds, in every game.

## What it means
- The rules reward cooperation: nothing has to be added to them.
- Two steps of sight are enough for it, although sharing what the units see makes it easier.
- So the obstacle is in the training. The first suspect is the reward, which pays the attackers only: see [4. Shared reward](../4-shared-reward/README.md).

## How to repeat it
These instructions belong to the commit `5d46e1b`, and they need the option `majority=false`: see "Which code they followed" in [EXPERIMENTS.md](../../../../docs/EXPERIMENTS.md).

The maps: `node lab.js`. The hunts were played by a script that is not published yet.
