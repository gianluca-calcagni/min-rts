# 10. Shared capture

*2026-12-30. One model trained, not adopted, but it explains why the cooperative models are weak.*

## Question
In [9. Necessary friends](../9-necessary-friends/README.md) the units cooperated, but the model played worse. The suspicion was that a capture created reward from nothing, because everybody who was necessary earned the full amount. Is it true?

## Wanted behaviour
The same cooperation, without losing strength against the computer players.

## Reward
A capture is worth `0.5` **in total**, shared equally among the attackers and any friend within two steps without whom the target would not have been captured. The captured unit pays `0.5`, as before. So what some earn is what somebody else has lost, except for the neutral units. The rest, the rule included, is the same as in experiment 9.

These outcomes were written down before the end of the training: if the cooperation stayed and the strength came back, the suspicion was right. If the strength stayed low, the cause was another one.

## What emerged

**The cooperation stays, perhaps weaker.** Hunts won by six hunters within 200 rounds, out of 40:

| Prey | Experiment 8 | Experiment 9 | This model |
|---|---|---|---|
| Baseline | 0 | 21 | 10 |
| Model of experiment 8 | 1 | 23 | 19 |
| This model | 4 | 14 | 6 |

In all the 10 hunts won against the baseline, a friend of the attacker was closing the way out.

**The strength does not come back.** Victories out of 96 games:

| | Experiment 8 | Experiment 9 | This model |
|---|---|---|---|
| Against two `Aggressive` | 96% | 75% | 81% |
| Against two `Hunter` | 81% | 27% | 42% |

**The cause is the start of the game.** Median number of units, 48 games for each number:

| | Experiment 8 | Experiment 9 | This model |
|---|---|---|---|
| At round 20, against two `Hunter` | 10 | 4 | 5 |
| At round 20, against two `Passive`, that is against nobody | **24** | **8** | **10** |
| Games won against nobody within 100 rounds | 47 | 29 | 26 |

The cooperative models gather the neutral units more than twice as slowly, even when nobody disturbs them. When they meet a `Hunter`, they are already fewer. Against each other the three models are equivalent: in 24 games with one of each, they were leading at the end of 7, 9 and 8.

## What it means
- **The suspicion was not confirmed.** A capture that creates no reward is cleaner, but it is not what makes the model strong.
- **To stay together and to expand are in conflict.** Whoever cooperates stays close to its friends (2.0 friends next to each unit, instead of 1.2), and whoever expands must leave them. It is the "creep or expand" question of the project, seen from the other side.
- **Playing only against itself hides the problem**, probably. If all the players expand slowly, nobody is punished for it. The three models look equivalent until they meet somebody who is fast.
- **What to try next**: the reward of experiment 9 with a different opponent at the table, for example a `Hunter`, or the older models. It needs no change to the code: `players=External,External,Hunter`. The units gained are compared among the trained players only, so a faster `Hunter` is felt through what it captures and the games it wins, not through how many units it has. The exam must then use other opponents.

The model was trained once, and some of the differences between experiments 9 and 10 can be due to chance. Moreover, the reward of this model did not have the mistake that was found later in the others, and the models without it are weaker even when they do not cooperate: see [14. Equal trainings](../14-equal-trainings/README.md).

## How to repeat it
These instructions belong to the commit `5d46e1b`: see "Which code they followed" in [EXPERIMENTS.md](../../../../docs/EXPERIMENTS.md).

From the root of the project, `git apply experiments/10-shared-capture/changes.patch`, then from the folder `python`, `python -m minrts.train_ppo --output recordings/shared-capture rules=../experiments/7-ideas-for-rules/majority.js`: 250 epochs, 52 minutes at low priority on a busy computer. The scripts that measured the behaviours are not published yet.
