# 1. Baseline

*2026-12-28. One model trained. It is the one of the players of type `Trained`.*

## Question
What do the units learn by playing against themselves, with the standard rules and a simple reward?

## Wanted behaviour
Expanding, staying together, attacking when it is convenient, and winning. The advanced tactics (pincers, flanking, holding a chokepoint) were hoped for, but nothing in the reward mentions them.

## Reward

At each round, a unit receives the sum of these numbers:

| Reward | For whom | Why |
|---|---|---|
| `0.05` for each unit gained by the player, minus the average of its rivals | All the units of the player | The units are a team, and what a rival gains is a loss. It is small, because it is shared by everybody |
| `+0.5` for capturing, `−0.5` for being captured | The attackers, and the captured unit | Each unit learns from what it has done by itself. All those that attack together earn the same |
| `+5` for the victory, `−5` for the defeat | All the units of the player | It is the real objective |

**How it was chosen.** Three versions, trained for 100 seconds each, then 48 games against two `Hunter`:

| Version | Victories |
|---|---|
| Large numbers, as in the older programs: `±100` for the result, `+1` for each unit gained | None |
| Small numbers, compared with the rivals | 38% |
| The same, plus the personal reward for each capture: the chosen one | 50% |

**What it really pays for.** Whoever captures a unit of a rival, in a game of three players, earns `0.5 + 0.075 = 0.575`. A friend that closes the way out earns only the `0.075` of the whole team, like any other unit on the other side of the map. So helping is worth almost eight times less than attacking.

## What emerged

| Behaviour | Did it emerge? | How we know |
|---|---|---|
| Expanding and winning | Yes | 99 victories out of 100 against two `Aggressive`, 80 out of 100 against two `Hunter`, up to 800 rounds |
| Defending the friends | Yes | From 29 to 72 successful defences in each of the four games of the module `standard` |
| Breaking a gate that two attackers cannot open | Yes, but it was a mistake of the rules | A third unit stepped into one of the attackers, and the defence stopped working. The rules have been corrected since then: see "The any-order principle" in [ARCHITECTURE.md](../../../../docs/ARCHITECTURE.md) |
| Cooperating in an attack | No | Hunting a lone unit, it never catches it: see [2. Coordination](../2-coordination/README.md). When a friend attacks a unit, those next to it avoid its way out: they go there in 1.7% of the cases, instead of 4.0% if the unit were not there |
| Finishing a game | Rarely | Against itself, 19 games out of 64 were over within 600 rounds: the last units run away at the same speed as their hunters |

## What it means
The model plays well locally, because locally is where it is paid. There is no sign of a common plan.

## How to repeat it
These instructions belong to the commit `5d46e1b`, and they need the option `majority=false`: see "Which code they followed" in [EXPERIMENTS.md](../../../../docs/EXPERIMENTS.md).

From the folder `python`, `python -m minrts.train_ppo --output recordings/my-baseline`: default options, 250 epochs, 12 minutes and 43 seconds on an Apple M4 busy with other programs. `ppo_model.pt` is the model, `metrics.json` is what happened at each epoch. The shares of victories in the metrics come from 96 games of up to 400 rounds, so they are slightly different from those above.
