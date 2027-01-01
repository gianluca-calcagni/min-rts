# 3. Recogniser

*2026-12-29. One model trained, which does not play: it is `recogniser.pt`, in the folder of the module.*

## Question
Can a model find the interesting moments of a game by watching it?

## Wanted behaviour
Telling when a player has an advantage that does not come from the number of its units, but from where they are. A tactic should look like that.

## Reward
None: it does not play. It guesses who will own each unit after 8 and after 32 rounds, who will win, and the final share of the units, then it is corrected by what has really happened. It must never reward the players, otherwise they would learn to please it rather than to win.

Its opponent is a second network that knows only how many units each player has. What the first one guesses better must come from the positions.

## What emerged

| Behaviour | Did it emerge? | How we know |
|---|---|---|
| Seeing more than the numbers | Yes | Its error is lower than the one of the second network on most of the maps, even on those never seen before |
| Recognising a coordinated team | Mostly | It gives a higher risk to a lone unit hunted by a coordinated team than by any other team, 85% of the times. Chance would be 50% |
| Knowing how dangerous a coordinated team is | No | It underestimates it, because it has never seen one play |
| Predicting the winner from the positions | No | The two networks are almost equivalent: at this level, whoever has more units usually wins |

The error about the owners after 8 rounds, in nats (the lower, the better), measured on games never used by the training:

| Maps | It sees the positions | It only counts the units |
|---|---|---|
| Default | 0.115 | 0.150 |
| Length 9, `carvings=6` | 0.131 | 0.192 |
| Length 8, `carvings=4`, never used by the training | 0.146 | 0.200 |
| Length 10, `carvings=2`, never used by the training | 0.137 | 0.201 |
| Length 7 | 0.253 | 0.145 |

The last line is an exception: with 24 more games of the same kind, the first network was better in 23 of them. When it is wrong, it can be very sure of itself.

On the four games of the module `standard`, whenever it expected a player to gain at least one unit, the average forecast was 3.3 units and the average outcome was 3.5.

The test about the coordinated team: 40 hunts for each kind of team, with six hunters and one lone unit that follows the baseline. The risk of the prey was compared at the times when exactly three hunters were nearby.

## What it means
A model can recognise a good position without being told what a tactic is. It cannot give it a name. The laboratory does the opposite: it knows the names of some tactics, but it finds them only when they succeed.

## How to repeat it
These instructions belong to the commit `5d46e1b`, and they need the option `majority=false`: see "Which code they followed" in [EXPERIMENTS.md](../../../../docs/EXPERIMENTS.md).

From the folder `python`, `python -m minrts.train_recogniser ppo_model.pt`: 605 games, 35,000 states, less than 5 minutes on an Apple M4, mostly on its GPU. How the networks work is in "Recogniser" in [ARCHITECTURE.md](../../../../docs/ARCHITECTURE.md). `metrics.json` contains the results on all the maps.
