# BLINKERS

Each unit sees only what is in front of it, so nobody knows what happens behind its back. This module starts from [facing](../facing/README.md), and it changes only the sight. What a module is, and how to make one, is in [MODULES.md](../../docs/MODULES.md).

## Rules

- **A unit sees the cells where it can go at once**, and nothing else. They are those in front of it: one cell, or more with the option `front` of the module `facing`.
- To look elsewhere, it must turn, and that takes a round.
- At the start a unit has no direction. It could go anywhere, so it sees all around itself until its first step.
- What does not change: a player knows who has stopped its units, even if they come from a side, and a unit always knows the holes next to it. See "Zero-knowledge with fairness" in [ARCHITECTURE.md](../../docs/ARCHITECTURE.md).
- A player sees what all its units see together. So two units can watch each other's back, if somebody coordinates them. The computer players do not do it, because each of their units reacts to what it sees by itself.

It is fair, whatever its options are.

## Options

Those of [facing](../facing/README.md), and one more:

| Option | Default | Description |
|---|---|---|
| `depth` | `1` | How many steps ahead a unit can see. With `1`, only the cells where it can go at once. With `2`, also what is right behind them, in a cone, but never its own sides |

The option `front` decides how wide the sight is, too. With the default, `front=1`, a unit sees only one cell.

## Rewards

Those of [standard](../standard/README.md). None of them mentions the sight.

## Experiments

- **Without any training**: [16. Blinkers](experiments/16-blinkers/README.md)
- **With two trained models**: [17. Learning to look](experiments/17-learning-to-look/README.md)

**In short**: it is the first rule with which the games of the trained players end, because whoever flees cannot see its hunter. Most of the captures come from somebody unseen. On the other hand the units do not cooperate, and they almost never stand still.

## Trained model

`ppo_model.pt` is the one of [17. Learning to look](experiments/17-learning-to-look/README.md) with `front=1`. The one with `front=3` is in the folder of the experiment.

## Games to watch

Three equal trained players. The best way to understand this module is to choose one of them in the replay viewer: what it does not see stays in the fog.

| Game | What happens |
|---|---|
| `ambush.jsonl` | One cell in front, 125 rounds. The units arrive from behind, and the first player takes everything |
| `seesaw.jsonl` | One cell in front, 302 rounds. The first two players overtake each other many times, with 20 units each after 200 rounds |
| `three-cells.jsonl` | Three cells in front, 144 rounds. A close game with 125 captures between the rivals |
| `last-two.jsonl` | Three cells in front, 286 rounds. After 50 rounds the leader has 38 units, and the last two escape for a long time |
