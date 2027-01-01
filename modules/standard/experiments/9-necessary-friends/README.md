# 9. Necessary friends

*2026-12-30. One model trained, not adopted, although the cooperation emerged.*

## Question
The [shared reward](../4-shared-reward/README.md) paid everybody near a capture, freeloaders included. What if it pays only those without whom the capture would have failed?

## Wanted behaviour
While a friend attacks, the others close the ways out, and the model still beats the computer players. The reward does not mention any way out.

## Reward

Only the second line is different from the [baseline](../1-baseline/README.md):

| Reward | For whom | Why |
|---|---|---|
| `0.05` for each unit gained by the player, minus the average of its rivals | All the units of the player | As before |
| `+0.5` for a capture | The attackers, **and any friend within two steps without whom the target would not have been captured** | Whoever is necessary earns as much as whoever attacks, and a bystander earns nothing |
| `−0.5` for being captured | The captured unit | As before |
| `+5` for the victory, `−5` for the defeat | All the units of the player | As before |

**How a friend is judged.** After each capture of a unit of a rival, the engine plays the round again without that friend. If the target is not captured any more, the friend was necessary. The idea is known as *difference rewards* (Wolpert and Tumer). It works with any rule that looks at the current round only, and it does not slow the training down noticeably.

The rule is the one of the [majority](../8-majority/README.md), so that only the reward changes between the two experiments.

## What emerged

**The units cooperate to catch a lone unit.** Hunts won within 200 rounds, out of 40:

| Hunters | Prey | Model of experiment 8 | This model |
|---|---|---|---|
| 6 | Baseline | 0 | **21** |
| 6 | Model of experiment 8 | 1 | **23** |
| 6 | Its own kind | 1 | 5 |
| 3 | Its own kind | 1 | 2 |

In all the 21 hunts won against the baseline, the prey was stepping away and a friend of the attacker was closing its way out. The scripted team is still better: three of its units catch this model 30 times out of 40.

**The attacks are fewer and better.** In 12 games against itself, 13% of the attacked units were captured, instead of 2%. The units stay closer: 13% of them have no friend next to them, instead of 37%.

**But it plays worse**, as with the shared reward:

| Victories, out of 96 games | After 50 epochs | After 150 | At the end | Experiment 8, at the end |
|---|---|---|---|---|
| Against two `Aggressive` | 93% | 79% | 75% | 96% |
| Against two `Hunter` | 67% | 42% | 27% | 81% |

In 24 games against two models of experiment 8, it was leading at the end of 5, where 8 would be chance. The games against itself still do not end: 1 out of 12.

## What it means
- **The cooperation can be learnt**, with a reward that does not describe it and without chosen positions.
- **Freeloading was not the only problem of the shared reward.** Without it, the model becomes weaker all the same.
- **The next suspect is that a capture creates reward from nothing.** Whoever is captured pays 0.5, while the others earn 0.5 *each*. So a long series of captures and recaptures is good for everybody, whoever wins. The numbers agree, but they do not prove it: the captures from a rival, in games of this model against itself, grew from 55 to 71 per game between the epochs 50 and 250, while the victories against `Hunter` fell. The captures grew in experiment 4 too.
- **What to try next**: a capture is worth 0.5 in total, shared among those who were necessary. In that way, what some earn is what somebody else has lost. **It was tried**, and it is not the cause: see [10. Shared capture](../10-shared-capture/README.md).

The model was trained once.

## How to repeat it
These instructions belong to the commit `5d46e1b`: see "Which code they followed" in [EXPERIMENTS.md](../../../../docs/EXPERIMENTS.md).

From the root of the project, `git apply experiments/9-necessary-friends/changes.patch`, then from the folder `python`, `python -m minrts.train_ppo --output recordings/necessary-friends rules=../experiments/7-ideas-for-rules/majority.js`: 250 epochs, 52 minutes at low priority on a busy computer. The scripts that measured the behaviours are not published yet.
