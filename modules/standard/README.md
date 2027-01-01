# STANDARD

The game as it is by default. All the other modules can start from this one. What a module is, and how to make one, is in [MODULES.md](../../docs/MODULES.md).

- **Rules**: a unit sees two steps away, and it is captured if its attackers are more than its defenders and the rival attackers together. The principles behind them are in "The any-order principle" and "Zero-knowledge with fairness", in [ARCHITECTURE.md](../../docs/ARCHITECTURE.md)
- **Option** `majority`, on by default: see "Options" in [README.md](../../README.md)
- **How to play**: `instructions.html`. Everything that can happen, with its look: `events.html`
- **Maps** for the laboratory: `chokepoint`, `funnel`, `pin`, `pincer`

## Rewards

A training pays each unit after each round. This table is about the reward `attackers`, which is the default:

| Reward | For whom |
|---|---|
| `0.05` for each unit gained by the player, minus the average of its rivals | All the units of the player |
| `+0.5` for a capture | All the units that have attacked the captured one, if it goes to their player |
| `−0.5` for being captured | The captured unit |
| `+5` for the victory, `−5` for the defeat | All the units of the player |

The reward `necessary` is the same, and it also pays `+0.5` to any friend within two steps without whom a rival would not have been captured. It teaches the units to cooperate, but the model becomes weaker: see [experiments/9-necessary-friends](experiments/9-necessary-friends/README.md). To choose it, add `reward=necessary` to a training.

How to write another one is in "Rewards" in [MODULES.md](../../docs/MODULES.md).

## Experiments

They are in the folder `experiments/`. What they have found, together with those of the other modules, is in [EXPERIMENTS.md](../../docs/EXPERIMENTS.md).

## Trained models

`ppo_model.pt` is the one of [experiments/1-baseline](experiments/1-baseline/README.md), and all the other models are compared with it. It learnt with `majority=false`. `recogniser.pt` has learnt from its games: see [experiments/3-recogniser](experiments/3-recogniser/README.md).

## Games to watch

The three players are the same model, trained in 13 minutes by playing against itself. The games were chosen out of 64, because they have a winner and they are different from each other:

| Game | Rounds | Winner | What happens |
|---|---|---|---|
| `seesaw.jsonl` | 532 | Player 3 | The most balanced one: each player leads for a while, until Player 3 takes over at round 125 |
| `fierce-battle.jsonl` | 472 | Player 1 | Player 2 dominates, then Player 1 overtakes it at round 147. The rivals capture 84 units from each other |
| `attrition.jsonl` | 368 | Player 1 | Player 1 has a small advantage for 200 rounds, and it slowly wears the others down |
| `snowball.jsonl` | 415 | Player 2 | Player 2 takes the lead at round 30, and its advantage never stops growing |

They are older than the recordings of today: they do not say what the captured units wanted to do.
