# 19. Dividing the work

*2027-01-01. One model trained, not adopted: it is weak, and the one of the next experiment is stronger.*

## Question
In the module [energy](../../README.md) the units that hold give the energy that the others spend. Do the units learn to divide the work, although each one decides by itself? Or does everybody wait for somebody else to hold?

## Wanted behaviour
Some units hold in a safe place while the others fight, and the games end.

## Reward
`energy`, the default one of [the module](../../README.md): the reward `attackers` of `standard`, plus 0.01 for whoever gives a point of energy, and minus 0.01 for whoever spends one. It does not say who should hold, nor where.

## Predictions
Written on 2027-01-01, before the training. The model plays against itself, unless something else is said:
1. **They do not freeze.** After round 20, a player orders more than it can pay in less than 10% of its rounds.
2. **They hold as much as they must, and not much more.** Between 50% and 65% of the orders are to hold. Less than 50% is not possible for long, unless many orders are stopped or the stash is being emptied.
3. **They divide the work.** The units with no rival within two steps hold more often than those that see one, by at least 20 points.
4. **They do not take turns all together.** A player with five units or more stays all still in less than 20% of its rounds.
5. **The games end**: at least half of them within 300 rounds.
6. **It is weaker than the models of the other modules against two `Hunter`**, which save their energy without having to learn it: between 40% and 75% of victories.

## What emerged

**They save their energy, and they stay together in camps.** The exam, 192 games for each question, except for the games against itself, which are 48. The model of `standard` has never learnt the rule:

| | Model of `standard` | This model |
|---|---|---|
| Victories against two `Aggressive` | 0% | 15% |
| Victories against two `Hunter` | 0% | **27%** |
| Units after 20 rounds, against two `Hunter` | 0.8 | 5.3 |
| Units after 20 rounds, against two `Passive` | 1.5 | 9.8 |
| Six units catch a lone one that plays as they do | 1% | **85%** |
| Games against itself that end within 300 rounds | 0% | 65% |
| Friends next to each unit | 0.62 | **3.26** |
| Units without any friend next to them | 42% | 5% |

In 48 more games, 83% ended. The strength did not grow during the training: against two `Hunter` it won 25% of the games after 50 epochs, and 25% after 250. Chance would be 33%, so this model is weaker than a `Hunter`.

**Who holds depends on the place.** 48 games against itself, up to 300 rounds:

| Where the unit is | Share of the orders | It holds |
|---|---|---|
| Next to a rival | 6% | **2%** |
| Two steps from a rival | 10% | 54% |
| It sees neutral units only | 4% | 40% |
| It sees nobody | 80% | 53% |

Whoever can fight fights. All the others seem to toss a coin at each round: a unit that has held holds again in 59% of the cases, and one that has not in 42%. So there are no lasting roles, such as a unit that holds for good while another one goes.

**More than half of the energy is burnt inside the camp.** After round 20, two orders out of three are towards the cell of a friend. 92% of them are far from any rival, so there is nothing to defend, and only 2% have any effect.

**The reward explains it.** It stops counting the energy as soon as the player has more than a point for each unit, so that nobody gets rich by holding forever. From there on an order costs nothing, not even a useless one. The stash stays just there: 1.16 points for each unit on average, and above the line in 54% of the rounds.

**The camps do not go hunting.** 24 games were watched up to round 400. Seven were not over after 300 rounds, in two ways:
- in four of them the leader had from 30 to 39 units and the rival only one, which nobody went to look for. Yet six units that start close to it catch it in 85% of the cases
- in three of them two camps stood in front of each other, with very few captures.

**The friends are not there to defend.** In those games a friend was defending 7% of the units attacked by a rival. 60% of them saved themselves by attacking back.

The predictions:
1. **Right.** 4.7% of the rounds after the 20th. But it is 29% in the first 20, when the energy is little and a single order too many wastes it all.
2. **Right, at the very edge**: 50.0%.
3. **Wrong, by little.** 53% instead of 35%, which is 18 points. The difference is all in the units next to a rival.
4. **Right.** 4% of the rounds: nobody orders anything in 1%, and the orders are too many in 3%.
5. **Right.** 65% in the exam, and 83% in the other games.
6. **Wrong.** 27%: much weaker than expected.

## What it means
- **The units can share a stash, although each one decides by itself.** The feared tragedy of the commons did not happen: nobody waits for somebody else to hold.
- **They stay closer than any other model that took the same exam**, and nobody pays them for it: 3.26 friends next to each unit, while the models of `facing` had 2.69. But it is a camp and not a team.
- **Bad choices are not expensive enough.** It is a flaw of the reward and not of the rule: the limit that stops the hoarding also makes the waste free. So nothing teaches the units to choose with care, which was the purpose of the energy.
- **The slow start makes it weak.** With two points of energy and a few units that cannot agree, almost a third of the first rounds is wasted, while the scripted players never waste any.
- **A weak unit is easy to catch, if somebody goes.** The rule solves the chase, but not the search. In the module [blinkers](../../../blinkers/README.md) it is the opposite: the units spread out and find everybody.
- **What to try next**, one change at a time, with two trainings:
  - *an order always costs*: whoever gives energy is paid only while it is needed, as now, but whoever spends it always pays. If the explanation above is right, most of the useless orders disappear
  - *no reward for the energy* (`reward=attackers`): it tells if the camps come from the rule or from the reward.
  - **They were tried**: see [20. Spending with care](../20-spending-with-care/README.md).
- **The model was trained once**, so the small differences can be due to chance.

A detail for whoever reads the numbers: an order towards a hole counts as holding, and it gives energy. The exam counts it among the others, so it reports 40% of orders to hold instead of 50%.

## How to repeat it
From the folder `python`, `python -m minrts.train_ppo --name first module=energy`: 250 epochs, 51 minutes at low priority. The exam: `python -m minrts.exam <model> module=energy`. The scripts of the other tables are not published yet.
