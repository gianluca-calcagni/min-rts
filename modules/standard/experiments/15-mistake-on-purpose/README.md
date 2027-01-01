# 15. The mistake on purpose

*2027-01-01. One model trained, not adopted: it is as strong as the baseline, and its reward has no principle behind it. The strength came back, so the mistake was a useful lesson.*

## Question
The models of the experiments [13](../13-corrected-reward/README.md) and [14](../14-equal-trainings/README.md) are weaker than the baseline. Is it because their reward does not have the mistake of the older one?

## Wanted behaviour
The strength of the baseline: about 79% of victories against two `Hunter`, and 20 units after 20 rounds against two `Passive`.

## Reward
`following`, of the small module in the folder [following](following/module.js). It is the reward `attackers`, plus the mistake written on purpose: 0.5 for a unit that wanted the cell of an enemy and did not capture it, if after the round the next cell in the same direction has a friend. It happens mostly when the enemy steps away and the unit takes its place, just behind a friend.

It is the older reward again. In 24 games of the baseline against itself the two were compared for each unit, and they were the same in all the 210,928 decisions, except for the last round of a game: the older code did not pay what happened there. The mistake was paid 573 times.

This reward is a test, not a proposal: it has no principle behind it, so it is not in the module `standard`.

## Predictions
Written before the end of the training. The yardstick is the chance between equal trainings: 4 points of victories, and 2 units at round 20.
1. **The strength comes back**: at least 75% of victories against two `Hunter`.
2. **The fast start comes back**: at least 18 units after 20 rounds, against two `Passive`.
3. **The choices are definite again**: the entropy at the end of the training is below 0.9, while it was between 1.01 and 1.05 without the mistake.
4. **The little cooperation disappears**: six units catch less than 5% of the lone baselines, instead of 7–13%.

## What emerged

The exam (`python -m minrts.exam`, 192 games for each question, `majority=false`). The models without the mistake are the three of experiment 14:

| | Baseline | Without the mistake | This model |
|---|---|---|---|
| Victories against two `Aggressive` | 95% | 88–92% | 97% |
| Victories against two `Hunter` | 80% | 66–70% | **82%** |
| Units after 20 rounds, against two `Hunter` | 10.4 | 7.4–7.8 | 9.5 |
| Units after 20 rounds, against two `Passive` | 21.1 | 13.5–15.2 | **20.1** |
| Lone baselines caught by six units | 1% | 7–13% | 6% |
| Lone units of the same kind caught by six units | 1% | 3–8% | 3% |
| Friends next to each unit, in games against itself | 1.36 | 1.14–1.36 | 1.16 |
| Orders to attack | 18% | 14–16% | 19% |
| Uncertainty of the choices at the end of the training (entropy) | 0.75 | 1.01–1.05 | 0.79 |

Alone against two baselines, it had the most units at the end of 32% of the games, where 33% would be chance. The models without the mistake did it in 17–24% of them.

The predictions:
1. **Right.** 82% of victories.
2. **Right.** 20.1 units.
3. **Right.** The entropy is 0.79.
4. **Wrong, by very little.** Six units catch 6% of the lone baselines, not less than 5%.

**When the mistake is paid.** Three models played against themselves, 48 games of 200 rounds each:

| | Baseline | Without the mistake (seed 1) | This model |
|---|---|---|---|
| Attacks | 68,393 | 43,635 | 76,954 |
| Units paid for a true capture | 3,520 | 3,104 | 3,379 |
| Units paid by the mistake | 946 | 534 | 1,046 |
| — in the first 20 rounds | 24 | 13 | 14 |
| Friends next to a unit, on average | 1.30 | 1.45 | 1.05 |
| Friends next to a unit that is paid by the mistake | 0.47 | 0.41 | 0.42 |

## What it means
- **The mistake made the baseline strong.** The two rewards are different in nothing else, and the difference between the models is three times the chance between equal trainings. Three models learnt with the mistake (the baseline, the one of experiment 8, and this one) and three without it: the first three are all stronger than the others.
- **It pays the units that go alone after an enemy.** They have less than half of the friends next to them than usual. The models that learnt with it attack about 60–75% more often.
- **It is a lesson that spreads.** The mistake is almost never paid in the first 20 rounds, and yet the whole advantage at round 20 comes from it. All the units share one network, which cannot tell a rival from a neutral unit: whoever learns to go after a rival also goes after the neutral units. This is the most likely explanation, but it was not tested.
- **The true reward is too shy.** An attack that makes an enemy leave its cell earns nothing, although it has gained something: the ground, and the choice of where the enemy goes. The mistake paid a part of it by chance.
- **What to try next**: a principle in place of the mistake, such as paying whoever takes the cell of an enemy that has just left it, with or without a friend beyond it. The risk is an endless chase that pays forever, so whoever is chased away should pay the same.

## How to repeat it
Copy the folder `following` into `modules/`. Then, from the folder `python`, `python -m minrts.train_ppo --checkpoint-every 125 --name mistake-on-purpose module=following majority=false`: 47 minutes at low priority on a busy computer. For the exam, `module=following` is not needed, because the rules are the standard ones.
