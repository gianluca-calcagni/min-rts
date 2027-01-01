# 16. Blinkers

*2027-01-01. Tests without any training. The rule was proposed by the product owner.*

## Question
In the module [facing](../../../facing/README.md) a unit cannot defend its back, but it still sees it. What happens if it sees only the cells where it can go at once?

## Wanted behaviour
Ambushes, scouts, and friends that watch each other's back. None of them can appear here, because nobody learns: these tests only tell if the rule gives them a reason to exist.

## Reward
None. The players are scripted, except for `Trained`, which follows the model of `facing` and does not know the rule. Since the next experiment the module has a model of its own, so `Trained` is another player now.

## Predictions
Written on 2027-01-01, before any test:
1. **It is fair**, with any front and any depth.
2. **Whoever flees is caught more often.** On the map `pincer`, the team `Rush` catches a unit that flees in at least half of the games, instead of 28% with `facing`: the prey does not know that somebody is behind it.
3. **The games of three `Hunter` are slower.** They do not notice what is next to them, so fewer games end within 300 rounds.
4. **Two steps ahead (`depth=2`) are halfway** between `facing` and one step.
5. **The model of `facing` plays much worse**, because it has never learnt to look around: less than half of the captures in the games against itself.

## What emerged

**The rule is fair**, with `front` at 1, 3 and 5, and with `depth` at 1 and 2.

**A prey that reacts is lost, a prey that never stops is safer.** Hunts of a lone unit won by its hunters, out of 200 games for each number. `Flee` steps away from the hunters that it sees and holds when it sees nobody. `Fugitive` does the same, but it goes on marching when it sees nobody:

| Map, hunters | Prey | `facing` | `blinkers` | `blinkers depth=2` |
|---|---|---|---|---|
| `pincer`, `Rush` | `Flee` | 36% | **100%** | 100% |
| `pincer`, `Rush` | `Fugitive` | 98% | **60%** | 57% |
| `flank`, `Rush` | `Flee` | 1% | **71%** | 100% |
| `flank`, `Rush` | `Fugitive` | 49% | **15%** | 10% |

With `Surround` instead of `Rush` the changes are the same: from 62% to 100%, from 97% to 62%, from 5% to 85%, and from 50% to 12%. With `front=3` the prey `Flee` is always caught too, while for `Fugitive` there is no clear direction: 86% becomes 84% on `pincer`, and 33% becomes 56% on `flank`.

**Nobody sees who captures them.** Three equal players on the usual maps, up to 300 rounds: 40 games of `Hunter` and 10 of `Trained`. A capture is *unseen* if the player that lost the unit was not seeing the attacker before the round. Only the captures from a rival count:

| | Games that end: `Hunter`, `Trained` | Unseen captures: `Hunter`, `Trained` | Units at round 20: `Hunter`, `Trained` |
|---|---|---|---|
| `facing front=1` | 32/40, 1/10 | 0%, 0% | 9.8, 10.4 |
| `blinkers front=1` | 17/40, 2/10 | **99%, 99%** | 6.6, 5.8 |
| `blinkers front=1 depth=2` | 32/40, 5/10 | 72%, 55% | 8.7, 8.9 |
| `facing front=3` | 40/40, 8/10 | 0%, 0% | 11.0, 11.6 |
| `blinkers front=3` | 40/40, 9/10 | **57%, 54%** | 10.4, 8.4 |
| `blinkers front=3 depth=2` | 39/40, 10/10 | 19%, 25% | 10.2, 11.5 |

The predictions:
1. **Right.**
2. **Right, but misleading.** 100% instead of 36%, or 28% in the 40 games of the laboratory. It is a weakness of that prey and not of fleeing: the one that never stops is caught less often than before.
3. **Right with one cell in front**, 17 games out of 40 instead of 32. With three cells all of them end, as before.
4. **Wrong.** Two steps ahead are not halfway. For the prey `Flee` they are as bad as one step or worse, and for the length of the games of `Hunter` they are the same as `facing`.
5. **Too close to call.** 101 captures in each game instead of 202, which is exactly half.

## What it means
- **Ambushes become possible, and with one cell in front they are everything.** When 99% of the captures come from somebody unseen, there is little to decide: a unit sees an attacker only if they face each other.
- **Three cells in front are more interesting.** About half of the captures are unseen and half are not, so it matters where a unit looks, and the games still end.
- **The rule pays whoever never stands still.** The same happened with a sight of one step, where the trained units learnt exactly that (see [6. One-step sight](../../../standard/experiments/6-one-step-sight/README.md)). It is the main risk of a training.
- **Watching each other's back needs a player that sees with all its units.** The trained units decide one by one, each with what it sees by itself and without any memory: a friend that sees the danger cannot warn them. Staying back to back could still emerge, but only as a habit.
- **What came next**: two trained models, in [17. Learning to look](../17-learning-to-look/README.md).

## How to repeat it
`node lab.js module=blinkers`, adding `depth=2` or `front=3`, compares it with `facing` on all the maps. The script of the two tables above is not published yet.
