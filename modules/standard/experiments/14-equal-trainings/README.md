# 14. Equal trainings

*2026-12-31. The models were not adopted: they are a measure of the chance between trainings.*

## Question
How different are two models trained in the same way? Only the seed changes, so any difference is chance. A difference of this size between two models of other experiments proves nothing.

## Wanted behaviour
None. The smaller the differences, the better.

## Reward
The same as [experiment 13](../13-corrected-reward/README.md): `attackers`, of the module `standard`. The seeds are 1 (the model of experiment 13), 10000001 and 20000001.

## Predictions
Written before the end of the training, and before any look at the new models:
1. **The strength changes a lot**: between the best and the worst of the three models, the share of victories against two `Hunter` differs by at least 10 points.
2. **All three are weaker than the baseline** against two `Hunter`, because the difference of experiment 13 is not only chance.
3. **The habits change little**: the share of units without a friend next to them, and of attacks among the orders, stay within 5 points.
4. **The cooperation does not emerge** in any of them: six of them catch less than 20% of the lone baselines.

## What emerged

The exam of the three models (`python -m minrts.exam`, 192 games for each question, `majority=false`). For the baseline, the average of the three exams:

| | Baseline | Seed 1 | Seed 10000001 | Seed 20000001 |
|---|---|---|---|---|
| Victories against two `Aggressive` | 94% | 92% | 90% | 88% |
| Victories against two `Hunter` | **79%** | **68%** | **66%** | **70%** |
| Units after 20 rounds, against two `Hunter` | 9.6 | 7.5 | 7.4 | 7.8 |
| Units after 20 rounds, against two `Passive` | **20.3** | **13.5** | **15.2** | **13.9** |
| Lone baselines caught by six units | 0% | 13% | 7% | 11% |
| Lone units of the same kind caught by six units | 0% | 8% | 4% | 3% |
| Units without any friend next to them | 34% | 34% | 39% | 33% |
| Orders to hold / to attack / to defend | 5 / 19 / 15% | 8 / 14 / 18% | 7 / 16 / 15% | 10 / 14 / 17% |
| Uncertainty of the choices at the end of the training (entropy) | **0.75** | **1.05** | **1.01** | **1.02** |

The margins of the shares of victories are about 6 points on each side.

The predictions:
1. **Wrong.** The three models are within 4 points of each other, which is less than the margins of the games.
2. **Right.** All three are weaker than the baseline, by 9 to 13 points.
3. **Wrong, by very little.** The lone units go from 33% to 39%. The attacks stay within 2 points.
4. **Right.** But all three catch something, while the baseline catches nothing.

**Their uncertainty is not the reason of their weakness.** The baseline has more definite preferences, so the models were tested again with theirs made sharper or softer, by dividing the last layer by a number (the temperature). No training is needed:

| | Temperature | Entropy | Against two `Hunter` | Units after 20 rounds, against two `Passive` |
|---|---|---|---|---|
| Baseline | 1 | 0.65 | 81% | 20.2 |
| Baseline, softer | 1.5 | 0.89 | 74% | 18.6 |
| Seed 1, as it is | 1 | 0.86 | 65% | 14.0 |
| Seed 1, sharper | 0.6 | 0.59 | 70% | 14.5 |
| Seed 10000001, sharper | 0.6 | 0.55 | 71% | 15.5 |
| Seed 20000001, sharper | 0.6 | 0.58 | 70% | 14.3 |

With the same uncertainty, the baseline still expands faster. It has learnt something else, not the same thing better.

## What it means
- **The chance between trainings is small, at least here**: 4 points of victories, 2 units at round 20, 6 points in the hunts. They are only three models of one kind, so it is a rough measure. A difference of 10 points or more in the victories deserves an explanation.
- **The weakness of experiment 13 is real.** It happened three times out of three.
- **The mistake in the older reward is the main suspect.** The older rules are not the reason: the model of [experiment 8](../8-majority/README.md) learnt with the mistake too, but with the rules already corrected, and it is as strong as the baseline (81% against two `Hunter`, 24 units at round 20 against two `Passive`, entropy 0.80). It is not a proof, because one smaller thing in the reward has changed as well: the captures of the last round of a game are paid now.
- **A possible explanation**: the mistake paid whoever follows an enemy that runs away towards a friend. It happens far more often than a real capture, so it could teach to go forward. It remains to be proved.
- **The comparison of experiment 10 was not fair.** Its reward did not have the mistake, while the model it was compared with did. Next to the models of this experiment, a part of its weakness has nothing to do with the cooperation. Experiment 9 had the mistake, and it was weak all the same: so the cooperation does have a price.
- **What to try next**: the reward of today, plus the mistake written on purpose. If the strength comes back, the mistake was a useful lesson, and the question becomes which principle is behind it. **It was tried**, and the strength came back: see [15. The mistake on purpose](../15-mistake-on-purpose/README.md).

## How to repeat it
From the folder `python`, `python -m minrts.train_ppo --checkpoint-every 125 --output recordings/equal-training majority=false seed=10000001`, and the same with `seed=20000001`: 47 minutes each, two at a time, at low priority on a busy computer.
