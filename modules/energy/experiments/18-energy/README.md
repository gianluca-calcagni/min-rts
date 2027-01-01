# 18. Energy

*2027-01-01. Tests without any training. The rule was proposed by the product owner.*

## Question
Each player has a stash of energy: whoever holds fills it, and any other order spends it (see [the rule](../../README.md)). Does it change how the players use their units, and do the games end?

## Wanted behaviour
Two roles that nobody assigns: about half of the units hold in a safe place, and the others fight. Then the units that hold become a target, and it pays to disturb them. None of this can appear here, because nobody learns: these tests only tell if the rule gives it a reason to exist.

## Reward
None. The players are scripted, except for `Trained`, which follows the model of `standard` and has never learnt to save energy. Since the next experiment the module has a model of its own, so `Trained` is another player now. Left alone it stops almost at once, so in these tests somebody else keeps its accounts, in two ways:
- **with a budget**: it orders only what it can pay, and the units that see an enemy go first. The scripted players do the same
- **all or nothing**: if it cannot pay for all its orders, then everybody holds.

## Predictions
Written on 2027-01-01, before any test. At that time, the units of a player that could not pay were resting, and each of them gave energy as if it were holding. After the first tests the product owner made the rule stricter: only who chooses to hold gives energy, and too many orders waste all of it. The numbers below follow the final rule.
1. **It is fair.**
2. **A lone unit cannot run away any more.** It must rest as often as it moves, while its hunters have the energy of a whole team. On the map `pincer`, the team `Rush` catches a unit that flees in more than 80% of the games, instead of 15%.
3. **The games end.** Three `Hunter`, which end 90% of the games with the standard rules, are not a test: the trained players are. Out of 10 games between three `Trained`, more than half end within 300 rounds, instead of none.
4. **The expansion is slower**: after 20 rounds, the players have less than two thirds of the units that they have with the standard rules.
5. **Spending with care beats spending blindly.** A team that lets its farthest units rest, and orders only what it can pay, has the most units at the end of more than half of the games against two teams that order everything and therefore rest all together every second round. Chance would be a third.
6. **The risk**: all the units could move in one round and rest in the next one, all together. It costs the same as keeping half of them on hold, and it needs no safe place.

## What emerged

**The rule is fair.**

**A unit alone is lost on open ground.** Hunts of a lone unit won by its hunters within 100 rounds, four on `pincer` and two on `funnel`, out of 200 games for each number. `Flee` holds when it sees nobody, `Fugitive` never stops, `Trained` has a budget:

| Map, hunters | Rules | `Flee` | `Fugitive` | `Trained` |
|---|---|---|---|---|
| `pincer`, `Rush` | `standard` | 18% | 1% | 2% |
| | `energy` | **100%** | **100%** | **100%** |
| `pincer`, `Surround` | `standard` | 61% | 23% | 58% |
| | `energy` | **100%** | **100%** | **100%** |
| `funnel`, `Rush` | `standard` | 47% | 11% | 1% |
| | `energy` | 48% | 71% | 50% |
| `funnel`, `Surround` | `standard` | 80% | 94% | 77% |
| | `energy` | 44% | 78% | 55% |

On open ground one hunter can go on while its friends hold, and the prey has no friends. On `funnel` it is not so simple: `Rush` improves, while `Surround`, which needs all its units at the same time, catches fewer units than before.

**The games end, if the players save their energy.** Three equal players on the usual maps, up to 300 rounds: 40 games of `Hunter` and 10 of `Trained`. A player *is all still* if it has five units or more, and none of them acts in that round:

| | Games that end | Units at round 20 | Captures per game | Rounds all still |
|---|---|---|---|---|
| `Hunter`, `standard` | 37/40 | 11.8 | 79 | 0% |
| `Hunter`, `energy` | 36/40 | 9.6 | 78 | 35% |
| `Trained`, `standard` | 0/10 | 9.6 | 60 | 0% |
| `Trained`, `energy`, with a budget | **9/10** | 6.7 | 48 | 2% |
| `Trained`, `energy`, all or nothing | **8/10** | 7.0 | 149 | 47% |
| `Trained`, `energy`, left alone | 0/10 | 1.7 | 2 | – |

In the last row, all the units want to go, nobody pays, and nothing happens any more.

**To divide the work pays.** Three teams with the plan `Rush`, 30 games. One has a budget, and its units far from the rivals hold. The other two do all or nothing. The first one has the most units at the end of **26 games out of 30**, and all the games end.

**The computer players can play it, and it favours the patient ones.** All of them respect their budget. Each type in 20 games of 200 rounds, against itself and against two `Hunter`:

| Type | Games that end, `standard` | `energy` | Leads two `Hunter`, `standard` | `energy` |
|---|---|---|---|---|
| `Hunter` | 18/20 | 18/20 | 5/20 | 4/20 |
| `Aggressive`, which holds until it sees somebody | 0/20 | 2/20 | 0/20 | **11/20** |
| `Defensive`, which holds until somebody is next to it | 0/20 | 0/20 | 0/20 | **9/20** |
| `Drunkard` | 1/20 | 6/20 | 0/20 | 0/20 |
| `Fugitive`, `Solitary`, `Retiring`, `Marching` | 0/20 | 0/20 | 0/20 | 0/20 |

With the standard rules whoever waits is always left behind. Here it saves energy while the two `Hunter` spend theirs, and it can answer with all its units.

The predictions:
1. **Right.**
2. **Right**: always, instead of 18%.
3. **Right, but only if somebody keeps the accounts**: 9 games out of 10, or 8. Without that, none.
4. **Wrong.** The expansion is slower, but less than expected: 81% of the units for `Hunter`, and 70% for `Trained`.
5. **Right**: 26 games out of 30. Chance would be 10.
6. **Not known yet.** With the final rule, going all together and then holding all together must be a choice: it does not happen by itself any more. It is still possible, and it loses against whoever divides the work.

## What it means
- **Waiting has a value for the first time.** The strongest scripted player is not always the one that attacks all the time.
- **It makes a lone unit weak without touching how the captures work.** Fleeing has been the reason why the games do not end since the first experiment. Here it costs as much as hunting, and a unit alone has nobody that pays for it.
- **It is the first rule that punishes a bad choice at once.** With the standard rules an order that fails costs nothing, so the trained units hold in few rounds only. Here a whole player can stop because its units have not agreed.
- **The risk is that everybody waits for somebody else to hold.** The energy is in common, but half a point of the reward goes to whoever captures, and only a twentieth to each friend. So a unit that holds works for the others: each one would rather go, and if they all do, nobody goes. Economists call it the tragedy of the commons. Whether the units get out of it by themselves is the question of a training.
- **The units decide one by one**, with the same network, and each one knows only how much energy there is for each unit. To divide the work, they must understand from what they see around themselves if they are among those that go. The units near a rival and those far from it see different things, so it is possible.
- **Disturbing who holds** has not been measured: no scripted team does it on purpose.
- **A warning**: twice the games seemed to end in the laboratory, and twice the players learnt to survive (see [5. Short sight](../../../standard/experiments/5-short-sight/README.md) and [11. Facing](../../../facing/experiments/11-facing/README.md)). This time the lone unit is not surprised, it is slower, so the result has a better reason to last. Only a training can tell.
- **What to try next**: train one model for 250 epochs with the reward `energy`, which pays whoever gives energy and charges whoever spends it (see [the reward](../../README.md)), and look at how many games end, how much energy is wasted, and where the units that hold are. Whether the same happens without that reward is a second question, for a second training. **The first one was done**: see [19. Dividing the work](../19-dividing-the-work/README.md).

## How to repeat it
`node lab.js module=energy` compares it with `standard` on all the maps, with the players `Trained` left alone. The script of the other tables is not published yet.
