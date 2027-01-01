# 20. Spending with care

*2027-01-01. Two models trained. The one of `careful` after 50 epochs is the model of the module, because it is the strongest. The final ones were not adopted.*

## Question
In [19. Dividing the work](../19-dividing-the-work/README.md) the units shared the stash, but they stayed in camps and wasted more than half of the energy among themselves. Is it because the reward makes the orders free when the player has plenty of energy? And do the camps come from the rule, or from the reward?

## Wanted behaviour
Units that spend energy only when it is worth it, and that leave the camp to go hunting.

## Reward
Two models, and each one changes a single thing:

| Model | Who gives a point of energy | Who spends one |
|---|---|---|
| Experiment 19, reward `energy` | `+0.01`, only while the player has up to a point for each unit | `−0.01`, only while the player has up to a point for each unit |
| `careful`, of the small module in the folder [careful](careful/module.js) | The same | **`−0.01`, always** |
| `attackers`, the reward of [standard](../../../standard/README.md) | **Nothing** | **Nothing** |

## Predictions
Written on 2027-01-01, before the training. The measures are those of experiment 19, whose numbers are between brackets.

About `careful`:
1. **The useless orders disappear.** After round 20, less than 25% of the orders that cost energy are towards a friend (66%).
2. **They hold more, and the stash grows**: more than 60% of the orders are to hold (50%), and there are more than 1.5 points for each unit (1.16).
3. **It plays better**: more than a third of victories against two `Hunter` (27%).
4. **The camps stay**: at least 2 friends next to each unit (3.26), because nothing in this reward pays whoever goes to look for the enemy.

About `attackers`:

5. **They waste more**: after round 20, a player orders more than it can pay in more than 10% of its rounds (4.7%).
6. **The camps are smaller**: less than 2 friends next to each unit, so they come from the reward and not from the rule.
7. **It is weaker than `careful`** against two `Hunter`.

## What emerged

The exam, 192 games for each question, except for the games against itself, which are 48. The third column is the checkpoint of `careful` after 50 epochs out of 250: it was examined because its victories were the best of the whole training.

| | Experiment 19 | `careful` | `careful`, after 50 epochs | `attackers` |
|---|---|---|---|---|
| Victories against two `Aggressive` | 15% | 3% | **31%** | 8% |
| Victories against two `Hunter` | 27% | 39% | **67%** | 17% |
| Units after 20 rounds, against two `Hunter` | 5.3 | 7.6 | 7.3 | 5.5 |
| Six units catch a lone one that plays as they do | 85% | **16%** | 87% | 82% |
| Games against itself that end within 300 rounds | 65% | **4%** | 27% | 79% |
| Friends next to each unit | 3.26 | 2.12 | 2.70 | 2.54 |

What they do in other games against themselves, up to 300 rounds: 48 games for the first and the last column, 40 for the others.

| | Experiment 19 | `careful` | `careful`, after 50 epochs | `attackers` |
|---|---|---|---|---|
| Games that end | 83% | **0%** | 33% | 94% |
| Orders to hold | 50% | **94%** | 66% | 49% |
| Captures from a rival, for each game | 25 | **10** | 77 | 36 |
| After round 20: orders that cost energy and go towards a friend | 66% | **12%** | 37% | 52% |
| After round 20: rounds with more orders than energy | 4.7% | 0.4% | 1.0% | **14.8%** |
| Points of energy for each unit, in teams of five or more | 1.2 | **113** | 31 | 0.8 |
| Rounds in which a team of five or more does nothing | 1% | **53%** | 1% | 1% |

**With a price on every order, they learn to spend with care, and then they make peace.** The useless orders almost disappear. But a unit that holds loses nothing, while one that goes pays at once and captures little. So at the end of the training everybody sits on a pile of energy that nobody will ever spend. Only whoever has a rival next to it still moves: it holds in 2% of the cases.

The peace came little by little. The same training, at its five checkpoints. The games against itself are 40 for the first and the last one, and only 8 for the others, while the victories come from the 96 games played during the training:

| Epochs | 50 | 100 | 150 | 200 | 250 |
|---|---|---|---|---|---|
| Captures from a rival, for each game | 77 | 53 | 33 | 24 | 10 |
| Orders to hold | 66% | 65% | 72% | 79% | 94% |
| Points of energy for each unit, in teams of five or more | 31 | 27 | 56 | 73 | 113 |
| Victories against two `Hunter` | 61% | 39% | 38% | 46% | 35% |

In one game of the last checkpoint, two players with 16 units each did not capture anybody in 400 rounds, and they saved about 5,000 points of energy each.

**Without any reward for the energy, they waste more, but the camps are still there.** They order too much in one round out of seven, and the stash is always short. They still learn to hold half of the time, because whoever does not hold cannot go: the rule teaches it by itself.

The predictions:
1. **Right.** 12%.
2. **Right, and far beyond it.** 94% of the orders, and 113 points for each unit.
3. **Right, by little**: 39%. After 50 epochs it was 67%.
4. **Right, by little**: 2.12.
5. **Right.** 14.8%.
6. **Wrong.** 2.54: the camps come mostly from the rule, and not from the reward of experiment 19.
7. **Right.** 17% against 39%.

## What it means
- **The explanation of experiment 19 was right**: the useless orders were there because they were free. With a price, they go from 66% to 12%.
- **But the cure is worse than the disease.** A price on every action is a price on war. Both the thresholds that were chosen before this training were passed, and yet the games do not end any more: they were the wrong thresholds.
- **A rule that rewards waiting needs something that punishes waiting forever.** In this module energy above one point for each unit has no use at all, because no player can give more orders than it has units. So hoarding is useless, and so is attacking somebody who hoards.
- **The price of energy decides between war and peace.** With no price there is war and waste, with a price on everything there is peace, and with the limit of experiment 19 something in between. The number that gives the best games is not a principle, so it is better to look for the answer in the rules.
- **Playing only against itself can make a model weaker.** As the players became peaceful together, they probably forgot how to win against somebody who attacks. Keep the checkpoints, and examine them.
- **What to try next**: the sight of [blinkers](../../../blinkers/README.md) together with the energy. A camp cannot be defended by whoever does not see its back, and a unit that waits in hiding would earn energy. There the ambushes were a habit, because waiting had no value. Here waiting has a value, but nobody has a reason to go.
- **Another idea was tried first**, a limit to the energy itself: the same players fight again. See [21. A cap on the energy](../21-a-cap-on-the-energy/README.md).
- **Each model was trained once.** The differences between the three rewards are large, but the best checkpoint was chosen among five, so its strength on other occasions could be a bit lower. The exam repeated it on other games: 67%, after 61% during the training.

## How to repeat it
Copy the folder `careful` into `modules/`. Then, from the folder `python`, `python -m minrts.train_ppo --name careful module=careful`, and `python -m minrts.train_ppo --name no-energy-reward module=energy reward=attackers`: 250 epochs, about one hour for both at the same time and at low priority. The exam: `python -m minrts.exam <model> module=energy`. The checkpoint is in the folder `epoch-0050` of the results. The scripts of the other tables are not published yet.
