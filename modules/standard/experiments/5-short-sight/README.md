# 5. Short sight

*2026-12-29. Tests without any training.*

## Question
How far a unit sees is a rule like the others. What changes if it is not two steps?

## Wanted behaviour
None, it is a survey. There was one hope: that waiting, scouting and hiding become choices.

## Reward
None, because nobody learns. The players of type `Trained` follow the [baseline](../1-baseline/README.md), which has learnt with two steps.

## What emerged

**With a shorter sight the games end.** Three equal players of type `Trained` on the usual maps, 60 games for each line, stopped after 300 rounds:

| Sight | Games won by somebody | Captures in each game | Defences in each game |
|---|---|---|---|
| Two steps (standard) | 7% | 34 | 35 |
| Three steps | 10% | 36 | 34 |
| One step | 88% | 47 | 70 |
| None: a unit only knows who has just stopped it | 80% | 83 | 56 |
| Three steps for whoever holds, one for the others | 87% | 48 | 66 |

With two steps the games do not end because of the last units: in 15 more games, stopped after 300 rounds, 11 had a player with at least 27 units, and rivals with 6 or fewer that nobody could catch. A unit that sees its hunter two steps away leaves in time. With one step it often notices the hunter too late.

**Closing the ways out pays less.** On the map `pincer`, a team that surrounds a fleeing unit catches it in 57% of the games with two steps, against 20% for a team that just chases it. With one step they are 100% and 57%: the prey is easier to catch for everybody. Without any sight both catch it always, because the prey never flees, so cooperating is useless.

**A gate cannot be held without sight.** Three units that defend a gate stop six attackers for all the 60 rounds with any sight from one step on. Without sight they always lose, after 5 rounds: they do not know which friend is about to be attacked.

**Some computer players stop playing.** With one step or none, the players of type `Aggressive` capture almost nothing: they wait until they see somebody.

## What it means
- **The sight decides if the games end.** It is the first change that does it without counting the rounds, which makes it a candidate for the problem described in "Stale games" in [ROADMAP.md](../../../../docs/ROADMAP.md).
- **The shortest sight is not the best one for the tactics.** With none, both the defence and the cooperation lose their value, at least for the scripted teams. One step keeps them.
- **It is not a proof.** The baseline and the scripted teams do not adapt. A model trained with one step could learn to keep running without seeing anybody, or to explore. Only a training can tell.

**After the training** the games did not end any more: see [6. One-step sight](../6-one-step-sight/README.md).

## How to repeat it
These instructions belong to the commit `5d46e1b`, and they need the option `majority=false`: see "Which code they followed" in [EXPERIMENTS.md](../../../../docs/EXPERIMENTS.md).

Copy `src/server/rules.js`, change the number of steps in `new Sight( … )`, and run `node lab.js rules=<your copy> games=60`. The last sight of the table is the example in "How far the units see" in [RULES_GUIDE.md](../../../../docs/RULES_GUIDE.md). The laboratory plays only 10 whole games of type `Trained`: the 60 games come from its method `Laboratory.tryWholeGames`.
