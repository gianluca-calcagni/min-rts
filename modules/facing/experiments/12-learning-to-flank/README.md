# 12. Learning to flank

*2026-12-30. Two models trained. The one with `front=1` is the model of the module.*

## Question
If the units have a direction, and if the models can see it, do they learn to flank by themselves?

## Wanted behaviour
Attacks against the side where the target is not looking, more often than chance. Hunts that catch a lone unit, and games that end.

## Reward
The one of the [baseline](../../../standard/experiments/1-baseline/README.md), with the majority: exactly as in [8. Majority](../../../standard/experiments/8-majority/README.md), which is the comparison. Nothing in it mentions the directions. Whoever is only turning towards an enemy that somebody else captures earns nothing.

Two models, trained in the same way: `front=3` (three cells ahead) and `front=1` (only one). Both with `turn=3`, which is fair. The rule is described in [11. Facing](../11-facing/README.md).

## Predictions
Written before the end of the training:

| Prediction | Outcome |
|---|---|
| 1. Attacking back becomes rare: it saves less than 20% of the attacked units | **Wrong.** 25% with `front=3`, and 64% with `front=1`. It was 45% in experiment 8 |
| 2. They learn to flank, and they play worse if the directions of the enemies are hidden | **Right**, but with `front=1` the second part is uncertain |
| 3. Six units catch a lone one of their own kind in at least a quarter of the hunts with `front=1`, and in less than a tenth with `front=3` | **Nearly.** 11 out of 40, and 5 out of 40 |
| 4. No more cooperation than before | **Wrong**, it grows a little |

## What emerged

Three equal players, 24 games for each column, stopped after 400 rounds. A unit that is attacked for many rounds counts once for each round.

| | Experiment 8, no directions | `front=3` | `front=1` |
|---|---|---|---|
| Captures from a rival, for each game | 53 | 100 | **178** |
| Made from behind | - | 58% | **97%** |
| Attacks that succeed from the front / from behind | 2% | 11% / 11% | **0.7% / 73%** |
| **What happened to the attacked units**: stepped away | 50% | 59% | **5%** |
| attacked back | 45% | 25% | **64%** |
| defended by a friend | 2.5% | 4.3% | 8.8% |
| captured | 2.4% | 11% | 21% |
| Captured by somebody else, while locked with a first attacker | 9% | 25% | 24% |

**They learnt to flank, and nobody told them.** An enemy is next to a unit that would have to turn to attack it. If we change only the direction of that enemy, and nothing else, the unit turns towards it with this probability:

| The enemy | `front=3` | `front=1` |
|---|---|---|
| looks at the unit | 4% | 11% |
| looks away | **11%** | **22%** |

The models use what they see. When one player out of three receives random directions for its rivals, it leads at the end of 15 games out of 96 with `front=3`, and of 24 with `front=1`, where 32 would be chance. The first one is a clear loss of strength, the second one could still be bad luck.

**With `front=1` the duels become locks.** Two units that look at each other and attack each other are both stopped, and none of them can leave: to step away it must turn first, and whoever turns is captured. A lock lasts 8 rounds on average, instead of 1.2. It ends when one of the two makes a mistake, or when a third unit arrives from behind. The second case is the classic manoeuvre of fixing an enemy from the front and hitting it from the flank: one capture out of four.

**With `front=3` whoever is attacked leaves.** An attack from behind is not better than one from the front, because the target escapes ahead.

**The hunts are still hard.** Hunts won by six hunters within 200 rounds, out of 40:

| Hunters | Prey | `front=6` | `front=3` | `front=1` |
|---|---|---|---|---|
| Experiment 8 | Experiment 8 | 1 | 25 | 22 |
| Experiment 8 | New model | - | 3 | 5 |
| New model | Experiment 8 | - | **37** | **32** |
| New model | New model | - | 5 | 11 |

The rule makes hunting easy against whoever does not know it. Once the prey has learnt it too, most of the advantage is gone.

**Most of the games do not end**: 2 out of 24 with `front=3`, and 12 out of 48 with `front=1`, instead of 3 out of 48 in experiment 8. The leader has more than thirty units, and it chases the last one.

**The computer players are harder to beat.** Victories out of 96 games. They follow the same rule, so the exam is not the same for the three models:

| | Experiment 8 | `front=3` | `front=1` |
|---|---|---|---|
| Against two `Aggressive` | 96% | 84% | 78% |
| Against two `Hunter` | 81% | 70% | 58% |

Both were still improving at the end: with `front=1`, from 45% to 58% against `Hunter` in the last 50 epochs.

## What it means
- **It is the first attacking tactic that emerges without being paid for.** The rule makes one side weaker, the units find it. The reward of the captures is enough.
- **A rule for a tactic must make something impossible, not only expensive.** With `front=3` there is always a way out, and the flank is worth little. With `front=1` there is none, and almost all the captures come from behind.
- **Being pinned emerges from the rule too.** Nobody wrote that a unit can be held in place by an enemy in front of it: it is a consequence of the direction and of the any-order principle.
- **The laboratory was wrong again about the end of the games**, as it was with the short sight: the players that had never learnt the rule ended all of them, those that have learnt it do not.
- **An indirect hint**: a unit without a direction has never moved, so it is probably neutral. The models of the other experiments could not tell a rival from a neutral unit.

Each model was trained once, so the small differences can be due to chance.

## How to repeat it
These instructions belong to the commit `5d46e1b`: see "Which code they followed" in [EXPERIMENTS.md](../../../../docs/EXPERIMENTS.md).

From the folder `python`, `python -m minrts.train_ppo --output recordings/facing front=1 turn=3`, and the same with `front=3`: 250 epochs, about 65 minutes each, both at the same time and at low priority. The scripts that measured the behaviours are not published yet.
