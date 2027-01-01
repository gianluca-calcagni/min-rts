# 6. One-step sight

*2026-12-29. Three models trained, none adopted.*

## Question
In the [survey about the sight](../5-short-sight/README.md), most games ended when the units could see one step instead of two. But those players had learnt with two steps. Do the games still end when the players have learnt with one?

## Wanted behaviour
Games that end, and units that make up for what they do not see: scouts, lines, ambushes. The reward mentions none of them.

## Reward
Three models, each trained once for 250 epochs. The only rule that is different is the sight.

| Model | Reward | Maps |
|---|---|---|
| `attackers` | The one of the [baseline](../1-baseline/README.md): a capture is paid to whoever attacks | The usual ones |
| `shared` | The one of the [shared reward](../4-shared-reward/README.md): a capture is paid to all the units of the player within two steps | The usual ones |
| `many-holes` | The one of the baseline | With many more holes (option `carvings=3`) |

## What emerged

**The games do not end any more.** Three equal players with a sight of one step, 15 games for each line, stopped after 300 rounds. The baseline is the model that has learnt with two steps:

| Model | Games won by somebody | Captures | Defences | Friends next to each unit | Units without any friend next to them |
|---|---|---|---|---|---|
| Baseline | 14 of 15 | 42 | 63 | 1.6 | 26% |
| `attackers` | 0 of 15 | 42 | 177 | 1.6 | 32% |
| `shared` | 0 of 15 | 41 | 180 | 2.2 | 19% |
| `many-holes` | 0 of 15 | 41 | 84 | 1.2 | 37% |

**The last units have learnt to never stand still.** At the end the leader often has more than 30 units, and it cannot catch the last one or two. When nobody is next to them, those units move in 93% to 99% of the rounds, against 75% for the baseline. When a rival is next to them, they are captured in 1% of the rounds, against 4%.

**The hunters have not learnt to cooperate.** Lone unit caught within 200 rounds, out of 40 hunts. With two steps of sight the baseline never catches itself (see [2. Coordination](../2-coordination/README.md)): with one step it does, because the prey notices its hunters too late. The other models have learnt how to avoid it:

| Hunters | Prey | Caught |
|---|---|---|
| 6 of the baseline | Baseline | 23 |
| 6 of `attackers` | Baseline | 22 |
| 6 of `shared` | Baseline | 20 |
| 6 of `many-holes` | Baseline | 24 |
| 6 of `attackers` | `attackers` | 4 |
| 6 of `shared` | `shared` | 1 |
| 6 of `many-holes` | `many-holes` | 4 |
| **3 of a scripted team that closes the ways out** | `attackers` | **38** |
| **3 of a scripted team that closes the ways out** | `shared` | **33** |

**The styles are different.** `attackers` moves in small squads that defend each other. `shared` stays in crowds and long chains: 45% of its intents go towards a friend, against 25%. `many-holes` spreads out and moves the most.

**The training is useful with this sight.** In 24 games between `attackers`, `shared` and the baseline, they were leading at the end of 9, 13 and 2. The shared reward does not look like a handicap here, while it was with two steps.

**The holes were not exploited.** The model trained with many holes has the fewest defences in a chokepoint, even on its own maps: 2 in each game, against 6 for `attackers`. In 24 games between the three models on those maps, `attackers` was leading at the end of 13, `shared` of 6 and `many-holes` of 5.

## What it means
- **A shorter sight is not a cure for the stale games.** It was an effect of players that did not know how to live with it. The same doubt is due for any rule that has been tried only with players that have not learnt it.
- **The games would end, if the hunters cooperated.** Three scripted units are enough to catch the same prey that escapes from thirty. The scripted team shares what its units see, while each unit of a model knows only what it sees by itself.
- **To flee is easier to learn than to hunt.** One unit alone can learn how to flee, while a hunt needs many units that learn their part at the same time.
- **More holes are not enough to teach the use of the chokepoints**, at least with this reward and this number of epochs.

How much to trust it: each model was trained once, so the differences between the three can be due to chance. What they have in common, that the games do not end and that the hunters do not cooperate, is more solid.

## How to repeat it
These instructions belong to the commit `5d46e1b`, and they need the option `majority=false`: see "Which code they followed" in [EXPERIMENTS.md](../../../../docs/EXPERIMENTS.md).

Copy `src/server/rules.js` to `python/one-step.js`, and change the number of steps in `new Sight( … )` from 2 to 1. Then, from the folder `python`:
- `python -m minrts.train_ppo --output recordings/one-step-attackers rules=one-step.js`
- the same with `carvings=3` for `many-holes`
- the same for `shared`, after `git apply experiments/4-shared-reward/changes.patch` from the root of the project.

Each one took about an hour, because the three were running together on a busy computer. The scripts that measured the behaviours are not published yet.
