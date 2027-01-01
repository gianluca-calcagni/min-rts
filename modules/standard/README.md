# STANDARD

The game as it is by default. All the other modules can start from this one. What a module is, and how to make one, is in [MODULES.md](../../docs/MODULES.md).

## Rules

- A unit sees two steps away.
- A unit is captured if its attackers are more than its defenders and the rival attackers together.

The principles behind them are in "The any-order principle" and "Zero-knowledge with fairness", in [ARCHITECTURE.md](../../docs/ARCHITECTURE.md). How to play is in `instructions.html`, and everything that can happen, with its look, is in `events.html`.

The maps for the laboratory are `chokepoint`, `funnel`, `pin` and `pincer`.

## Options

| Option | Default | Description |
|---|---|---|
| `majority` | `true` | Who wins a contest. If `false`, a unit is captured only if nobody defends it and nobody else attacks it: this is called unanimity |

## Rewards

A training pays each unit after each round. This table is about the reward `attackers`, which is the default:

| Reward | For whom |
|---|---|
| `0.05` for each unit gained by the player, minus the average of its rivals | All the units of the player |
| `+0.5` for a capture | All the units that have attacked the captured one, if it goes to their player |
| `−0.5` for being captured | The captured unit |
| `+5` for the victory, `−5` for the defeat | All the units of the player |

The reward `necessary` is the same, and it also pays `+0.5` to any friend within two steps without whom a rival would not have been captured. It teaches the units to cooperate, but the model becomes weaker: see [9. Necessary friends](experiments/9-necessary-friends/README.md). To choose it, add `reward=necessary` to a training.

How to write another one is in "Rewards" in [MODULES.md](../../docs/MODULES.md).

## Experiments

- **The first model, and why its units do not cooperate**: [1. Baseline](experiments/1-baseline/README.md), [2. Coordination](experiments/2-coordination/README.md), [3. Recogniser](experiments/3-recogniser/README.md)
- **Other rewards**: [4. Shared reward](experiments/4-shared-reward/README.md), [9. Necessary friends](experiments/9-necessary-friends/README.md), [10. Shared capture](experiments/10-shared-capture/README.md)
- **Other rules**, before they could be modules: [5. Short sight](experiments/5-short-sight/README.md), [6. One-step sight](experiments/6-one-step-sight/README.md), [7. Ideas for new rules](experiments/7-ideas-for-rules/README.md), [8. Majority](experiments/8-majority/README.md)
- **Why the first model is strong**: [13. Corrected reward](experiments/13-corrected-reward/README.md), [14. Equal trainings](experiments/14-equal-trainings/README.md), [15. The mistake on purpose](experiments/15-mistake-on-purpose/README.md)

**In short**: the units defend each other, but they do not cooperate in an attack, and the games of the trained players do not end. What all the experiments mean together is in [EXPERIMENTS.md](../../docs/EXPERIMENTS.md).

## Trained model

`ppo_model.pt` is the one of [1. Baseline](experiments/1-baseline/README.md), and all the other models are compared with it. It learnt with `majority=false`.

This module has a second model, `recogniser.pt`, which does not play: it has learnt from the games of the first one to find the interesting moments (see [3. Recogniser](experiments/3-recogniser/README.md)).

## Games to watch

The three players are the same model, trained in 13 minutes by playing against itself. The games were chosen out of 64, because they have a winner and they are different from each other:

| Game | Rounds | Winner | What happens |
|---|---|---|---|
| `seesaw.jsonl` | 532 | Player 3 | The most balanced one: each player leads for a while, until Player 3 takes over at round 125 |
| `fierce-battle.jsonl` | 472 | Player 1 | Player 2 dominates, then Player 1 overtakes it at round 147. The rivals capture 84 units from each other |
| `attrition.jsonl` | 368 | Player 1 | Player 1 has a small advantage for 200 rounds, and it slowly wears the others down |
| `snowball.jsonl` | 415 | Player 2 | Player 2 takes the lead at round 30, and its advantage never stops growing |

They are older than the recordings of today: they do not say what the captured units wanted to do.
