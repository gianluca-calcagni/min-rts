# 11. Facing

*2026-12-30. Tests without any training.*

## Question
Almost all the attacks fail because the target steps away or attacks back, and both are free (see [8. Majority](../../../standard/experiments/8-majority/README.md)). What happens if each unit looks in one direction, so that it can do neither of them towards its back?

## Wanted behaviour
Flanking: it matters which side a unit is attacked from. This prediction was written before the tests: *one hunter in front and one behind do better than two hunters side by side*.

## Reward
None, because nobody learns. The players are scripted, and those of the teams (`Surround`, `Rush`, `Flee`) know the rule.

## The rule
Two options describe it, `front` and `turn`. Since then it has become the module [facing](../../README.md). A unit can step only into the cells in front of it, otherwise it spends the round to turn. The first direction is free. A unit that is turning neither attacks, nor defends, nor blocks anybody.

It is fair with `turn=3`. If a unit turns more slowly, whoever must go straight back has to choose a side, and it is always clockwise: left and right are not equal.

## What emerged

**The prediction was half right.** Two hunters next to a lone unit, on open ground, `front=3`. Captures within 15 rounds, out of 200 games for each number:

| Where the hunters are | The prey flees | The prey attacks back |
|---|---|---|
| Side by side, behind it | **0%** | **100%** |
| One in front, one behind | 26% | 97% |
| Side by side, in front of it | **49%** | 99% |

With all the cells in front (`front=6`), the first column is 0%, 22%, 0%, and nobody is ever captured in the second one. So the best side depends on what the prey does:
- **whoever flees must be met from the front**, because it can only leave ahead. Who chases it from behind never catches it
- **whoever fights must be attacked from behind**. From there, 100% of the preys are captured within two rounds, and only 30% from the front.

**A narrow front makes hunting possible.** Hunts won by a team that surrounds a lone unit that flees, on the usual maps, within 100 rounds, out of 60:

| Hunters | `front=6` | `front=5` | `front=3` | `front=1` |
|---|---|---|---|---|
| 2 | 1 | 0 | 2 | **19** |
| 3 | 4 | 10 | 11 | **33** |
| 4 | 22 | 24 | 19 | **46** |
| 6 | 40 | 36 | 42 | **52** |

The same, if the prey is a `Hunter`, which attacks back:

| Hunters | `front=6` | `front=5` | `front=3` | `front=1` |
|---|---|---|---|---|
| 2 | **0** | **56** | 52 | 44 |
| 3 | 27 | 58 | 60 | 53 |

**The speed of turning matters less.** With `front=3`, three hunters win 11, 15 and 20 hunts out of 60 with `turn=3`, `2` and `1`.

**The games of the baseline end.** Out of 10 games of up to 300 rounds, somebody wins 0 with `front=6`, 10 with `front=3` and 9 with `front=1`. The baseline does not know the rule, so this only says that it is not used to it.

## What it means
- **Attacking back stops being free as soon as units have a back**, even with `front=5`, where only one cell out of six is behind. It was the reason of 39% of the failures.
- **Stepping away stays almost free until the front is one cell.** With three cells ahead there is always a way out, and the hunters lose time turning too.
- **It is the first rule that asks for two opposite tactics**, to cut off whoever flees and to flank whoever fights. A player must guess the intention of the rival to choose the right one. Nothing in the rule mentions it.
- **`front=3 turn=3` and `front=1 turn=3` are the settings to try next.** The first one is gentle, the second one changes the most. Both are fair.
- **The defences have a direction too**: a friend can only be defended by whoever looks at it. Nobody has measured the walls yet.
- **What happens when the models learn it** is in [12. Learning to flank](../12-learning-to-flank/README.md).

## How to repeat it
These instructions belong to the commit `5d46e1b`: see "Which code they followed" in [EXPERIMENTS.md](../../../../docs/EXPERIMENTS.md).

`node lab.js front=3`, or any other value, compares it with the standard rules. In the project of today it is `node lab.js module=facing front=3`. The map `flank` has two hunters and a lone unit. The scripts of the two tables above are not published yet.
