# 4. Shared reward

*2026-12-29. One model trained, not adopted.*

## Question
Is the reward the reason why the units of the [baseline](../1-baseline/README.md) do not cooperate?

## Wanted behaviour
While a friend attacks a unit, the others close its ways out. The reward must not mention it, otherwise it would be taught instead of emerging.

## Reward

Only the second line is different from the baseline:

| Reward | For whom | Why |
|---|---|---|
| `0.05` for each unit gained by the player, minus the average of its rivals | All the units of the player | As before |
| `+0.5` for a capture | **All the units of the player within two steps of the captured one**, whatever they were doing | Whoever closes the way out now earns as much as whoever attacks. Two steps, because it is how far a unit sees |
| `−0.5` for being captured | The captured unit | As before |
| `+5` for the victory, `−5` for the defeat | All the units of the player | As before |

**What it really pays for.** Helping is worth as much as attacking: `0.575` instead of `0.075`. But a unit that does nothing earns the same, if it is close enough.

## What emerged

| Behaviour | Baseline | Shared reward |
|---|---|---|
| **Closing the way out**: a unit is next to a rival attacked by a friend, and it steps where the rival could flee | 1.7% | 9.5% |
| The same unit goes there, if the rival were not there | 4.0% | 4.5% |
| **Hunting**: lone unit caught by 2, 3 and 6 hunters, out of 60 hunts each | 0, 0, 0 | 4, 8, 21 |
| **Winning** against two `Aggressive`, out of 96 games | 98% | 71% |
| **Winning** against two `Hunter`, out of 96 games | 79% | 9% |

- **The cooperation is real.** The units go to the way out twice as often as they would without a prey, while those of the baseline avoid it. In all the 21 hunts won by six hunters, a friend was closing the way out.
- **The model is much weaker.** In 24 games of one baseline against two of these models, the baseline was leading at the end of 19. In 24 games of one of these models against two baselines, it was leading at the end of one.
- **It did not improve with time.** Its victories against two `Hunter` were 31% after 50 epochs, 15% after 100, and 9% at the end, while those of the baseline were 69% after 125 and 79% at the end.
- **Its games are more violent.** Playing against itself, there are about 56 captures from a rival in 300 rounds, instead of 30 (12 games each). The share of the captures with a closed way out is the same, about 30%: in a crowded battle it happens by chance.

## What it means
**The reward decides if the units cooperate**, but this one does not tell whoever helps from whoever is just passing by. Perhaps this is why the model is weaker: it is a guess, and it was not tested. At the end of the training its choices were also more random than those of the baseline.

**What to try next**: pay only whoever was necessary for the capture. **It was tried**: see [9. Necessary friends](../9-necessary-friends/README.md).

## How to repeat it
These instructions belong to the commit `5d46e1b`, and they need the option `majority=false`: see "Which code they followed" in [EXPERIMENTS.md](../../../../docs/EXPERIMENTS.md).

Apply `changes.patch` to the project (`git apply experiments/4-shared-reward/changes.patch`), then `python -m minrts.train_ppo --output recordings/shared-reward` from the folder `python`: the settings are the same as those of the baseline. It took 47 minutes, because the computer was busy. The scripts that measured the behaviours are not published yet.
