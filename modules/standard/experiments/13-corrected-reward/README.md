# 13. Corrected reward

*2026-12-31. The model was not adopted: it is weaker than the baseline, and [experiment 14](../14-equal-trainings/README.md) shows that it is not by chance.*

## Question
The reward of the [baseline](../1-baseline/README.md) had a mistake: a unit was paid for a capture also when its target had escaped, if the unit took its place and there was a friend just beyond it. Did it matter?

## Wanted behaviour
The same as the baseline. If the mistake was a disturbance, the units should play better without it. If it taught something useful, such as pushing an enemy towards a friend, they should play worse.

## Reward
The reward `attackers` of the module `standard`: the same numbers as the baseline, without the mistake.

## Predictions
Written before the end of the training:
1. **The strength does not change**: against two `Aggressive` and two `Hunter`, the share of victories is within 10 points of the one of the baseline.
2. **The cooperation does not emerge**: six hunters catch a lone unit in less than 10% of the hunts.
3. **The habit that was paid by mistake becomes weaker**: a unit next to an enemy steps towards it more often when there is a friend just beyond it, and this preference is smaller in the new model.
4. **The games still do not end**, because the last units run away as before.

## What emerged

Both models played on the rules of today, with `majority=false`.

| | Baseline | This model |
|---|---|---|
| Victories against two `Aggressive`, 192 games | 95% | 94% |
| Victories against two `Hunter`, 192 games | **80%** | **65%** |
| Lone units caught by six hunters within 200 rounds, the prey being the baseline | 0 out of 60 | 6 out of 60 |
| The same, the prey being this model | Not measured | 1 out of 60 |
| Steps towards a rival next to it, with a friend just beyond it | 54.0% | 48.3% |
| The same, without any friend there | 48.7% | 42.6% |
| Friends next to each unit, in 12 games against itself | 1.16 | 1.38 |
| Median number of units at round 20, against two `Passive` (96 games) | **19** | **14** |
| The same, against two `Hunter` | 10 | 7 |
| Games against itself that were over within 300 rounds | 0 out of 12 | 0 out of 12 |

With two baselines at the table, this model was leading at the end of 3 games out of 24, where 8 would be chance. With two models like this one, a baseline was leading in 11.

The predictions:
1. **Wrong.** Against `Hunter` it lost 15 points.
2. **Wrong, by very little.** It caught 10% of the preys, and all of them were baselines. A scripted team catches them all.
3. **Wrong.** The preference for the enemies with a friend beyond them is the same: 5.7 points instead of 5.3. So it does not come from the mistake.
4. **Right.**

## What it means
- **It is the pattern of the cooperative models again**: the units stay closer, they expand more slowly, and they lose to `Hunter`. This time nothing in the reward asks for it.
- **The mistake may have helped the baseline**, because it paid whoever keeps following an enemy. This is a guess. Two more things are different: the baseline learnt with the older rules, where a defence could be broken by stepping into an attacker, and the captures of the last round of a game are paid now.
- **It may also be chance.** When this was written, nobody had ever repeated a training with another seed. **It was measured**, and it is not chance: see [14. Equal trainings](../14-equal-trainings/README.md), which also excludes the older rules. The cause is the mistake: see [15. The mistake on purpose](../15-mistake-on-purpose/README.md).

## How to repeat it
From the folder `python`, `python -m minrts.train_ppo --checkpoint-every 125 --output recordings/corrected-reward majority=false`: 250 epochs, 44 minutes at low priority on a busy computer. Most of the behaviours are now measured by `python -m minrts.exam`.
