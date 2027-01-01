# 17. Learning to look

*2027-01-01. Two models trained. The one with `front=1` is the model of the module.*

## Question
Each unit sees only the cells where it can go at once. Do the units learn to come from behind unseen, to look around before going on, or to stay back to back?

## Wanted behaviour
Ambushes, scouts, and friends that watch each other's back.

## Reward
`attackers`, the one of [standard](../../../standard/README.md), as it is. Nothing in it mentions the sight, nor the directions.

Two models, trained in the same way: `front=1` and `front=3`, with `depth=1`.

## Predictions
Written on 2027-01-01, before the training. Two models, with one cell in front (`front=1`) and with three (`front=3`), compared with those of [12. Learning to flank](../../../facing/experiments/12-learning-to-flank/README.md):
1. **They never stand still.** The units hold in less than 5% of their orders, and less often than those of experiment 12.
2. **The one with `front=1` becomes weaker**: less than 58% of victories against two `Hunter`. The other one does not: at least 65%.
3. **They come from where nobody looks.** With `front=3`, more than 57% of the captures from a rival are unseen, which is the share of the scripted `Hunter`.
4. **They do not look around for its own sake.** Nobody is paid for it and nobody remembers what was seen, so a unit turns only towards somebody, or to go somewhere.
5. **The games do not end**: less than a quarter of those of the models against themselves.

## What emerged

The same exam for these two models and for those of experiment 12, which play the same game with a full sight. Each percentage is about 192 games, except for the games against itself, which are 48:

| | `facing front=1` | `blinkers front=1` | `facing front=3` | `blinkers front=3` |
|---|---|---|---|---|
| Victories against two `Aggressive` | 79% | 96% | 85% | 100% |
| Victories against two `Hunter` | 61% | **96%** | 64% | **95%** |
| Units after 20 rounds, against two `Hunter` | 9.5 | 15.0 | 13.2 | 19.1 |
| Six units catch a lone one that plays as they do | 14% | 6% | 8% | **55%** |
| **Games against itself that end within 300 rounds** | 6% | **83%** | 0% | **100%** |

The `Hunter` follow the same rule as the model, so with `blinkers` they see less too. But it is not enough to explain the victories: the model of `facing`, which has never learnt to play with this sight, wins 5% and 1% of those games.

**The games end, for the first time after a training.** In all the other experiments the trained players learnt to survive, and the leader could not catch the last units.

**Most of the captures come from somebody unseen.** Three equal players, 20 games for each column, up to 300 rounds:

| | `facing front=1` | `blinkers front=1` | `facing front=3` | `blinkers front=3` |
|---|---|---|---|---|
| Captures from a rival, for each game | 165 | 84 | 96 | 81 |
| By somebody that the player was not seeing | 0% | **97%** | 0% | **61%** |
| The same, when it has three units or fewer | 0% | 99% | 0% | 59% |
| Orders to hold | 18% | 1% | 14% | 2% |
| Orders spent to turn | 54% | 18% | 32% | 2% |
| Friends next to each unit | 2.69 | **0.13** | 2.69 | **0.69** |

**With one cell in front, a unit turns, looks, and decides.** What it does in the round after a turn depends on what it finds ahead:

| Ahead there is | `blinkers`: it turns again | `facing`: it turns again |
|---|---|---|
| nobody | 8% | 57% |
| a friend | **88%** | 69% |
| an enemy | 0% | 3% |

If the way is free it goes, if there is an enemy it attacks, if there is a friend it looks for another way. With `facing` the units often turn on the spot even if the way is free. With `front=3` a unit almost never needs to turn, because it can go on and bend.

The predictions:
1. **Right.** They hold in 1% and 2% of their orders, instead of 18% and 14%.
2. **Wrong for `front=1`**, which becomes much stronger: 96%. Right for `front=3`: 95%.
3. **Right, but by little**: 61%.
4. **Right.** Three turns out of four are followed by a step, and nobody turns to look at its friends, nor to check its back.
5. **Completely wrong.** 83% and 100% of the games end.

## What it means
- **To flee, a unit must know from whom.** With a full sight, fleeing is easier to learn than hunting, and the games do not end. Here whoever flees does not see its hunter, so the advantage is gone. It is a principled way to end the games: nobody counts the rounds.
- **A short sight was not enough, a direction was not enough, the two together are.** With one step of sight all around the last units learnt to never stand still (see [6. One-step sight](../../../standard/experiments/6-one-step-sight/README.md)). They do it here too, but whoever arrives from behind is not seen.
- **With `front=1` the numbers win, and not the hunters.** Six units almost never catch a lone one, but thirty or more fill the map and find it. With `front=3` six are enough in half of the hunts.
- **No cooperation.** The units do not watch each other's back: they spread out as never before, and 87% of them have no friend next to them with `front=1`. Each one decides with what it sees by itself, so a friend that sees a danger cannot warn it. To stay together pays nothing.
- **Ambushes are a habit and not a plan.** The units arrive from behind, but nobody waits in hiding: they never stand still. It may be different if holding had a value, as in the module [energy](../../../energy/README.md).
- **Each model was trained once.** The differences are far larger than those between equal trainings (see [14. Equal trainings](../../../standard/experiments/14-equal-trainings/README.md)), and the two models agree. Before building on it, another training with a different seed would be wise.

## How to repeat it
From the folder `python`, `python -m minrts.train_ppo --name front-1 module=blinkers front=1`, and the same with `front=3`: 250 epochs, a bit more than one hour for both at the same time and at low priority. The exam: `python -m minrts.exam <model> module=blinkers front=1 --reference ../modules/facing/ppo_model.pt`. The script of the last two tables is not published yet.
