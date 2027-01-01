# FACING

Each unit looks in one direction. To go anywhere else it must spend a round to turn, so it can be attacked from behind. This module starts from [standard](../standard/README.md), and it adds one rule. What a module is, and how to make one, is in [MODULES.md](../../docs/MODULES.md).

## Rules

- A unit can step only into the cells **in front** of it: the one where it looks, and with some options those on its sides. After that, it looks where it wanted to go, even if it was stopped.
- To go anywhere else, it spends the round to turn. In that round it wants no cell: it neither attacks, nor defends, nor blocks anybody.
- At the start a unit has no direction, and the first one is free. So nobody has an advantage from the way it was placed.
- A captured unit keeps its direction. Everybody who sees a unit knows where it looks.

It happens before all the other rules, and it depends on one unit at a time. So the order of the units does not matter, and the any-order principle still holds.

The map for the laboratory is `flank`, next to those of `standard`.

## Options

| Option | Default | Description |
|---|---|---|
| `front` | `1` | How many of the six cells around a unit are in front of it: `1`, `3` or `5`. They are always an odd number, so that left and right are equal |
| `turn` | `3` | How much a unit can turn in one round, in sixths of a circle, from 1 to 3. With `3` it turns towards any direction at once. With less, left and right are not equal: whoever must go straight back turns clockwise |

The default is one cell, because it is the one that changes the game the most: with three there is always a way out, so the flank is worth little.

## Rewards

Those of [standard](../standard/README.md). Whoever spends the round to turn does not attack, so it earns nothing for a capture.

## Experiments

- **Without any training**: [11. Facing](experiments/11-facing/README.md)
- **With two trained models**: [12. Learning to flank](experiments/12-learning-to-flank/README.md)

**In short**: attacking from behind emerged by itself, without any reward for it. The last units still run away.

## Trained model

`ppo_model.pt` is the one of [12. Learning to flank](experiments/12-learning-to-flank/README.md) with `front=1`. The one with `front=3` is in the folder of the experiment.

## Games to watch

| Game | What happens |
|---|---|
| `hunt.jsonl` | Six units hunt a lone one, and they catch it after 78 rounds |
| `locks.jsonl` | Three equal players. The duels lock, because whoever turns is captured, and a third unit that comes from behind breaks them |
