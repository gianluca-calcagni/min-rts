# 22. Learning with the cap

*2027-01-01. One model trained, not adopted: it plays the capped game worse than a model that has never learnt with the cap.*

## Question
In [21. A cap on the energy](../21-a-cap-on-the-energy/README.md) the players that had made peace fought again, as soon as nobody could have more energy than units. But they had learnt without the cap. What do the units do when they learn with it?

## Wanted behaviour
Units that leave the camp to look for others, because a full stash is wasted and only more units make room for more energy.

## Reward
The reward `energy` of [the module](../../README.md), with the option `cap=true`. Whoever gives a point of energy earns 0.01, and whoever spends one pays 0.01, but only if the stash is not full at the end of the round. Only the cap is new since [19. Dividing the work](../19-dividing-the-work/README.md).

## Predictions
Written on 2027-01-01, before the training. Between brackets there are the numbers of experiment 19, without the cap.
1. **The games end**: more than half of the games against itself, in the exam (65%).
2. **No peace**: more than 20 captures from a rival for each game (25), and less than 75% of the orders are to hold (50%).
3. **The stash stays nearly full**: more than 0.75 points for each unit, in teams of five or more (1.16).
4. **The waste is still there**: after round 20, more than 40% of the orders that cost energy go towards a friend (66%), because up to half of the units can go for free when the stash is full.
5. **The camps are still there**: at least 2 friends next to each unit (3.26). Nothing tells a unit that there is somebody to find beyond what it sees.
6. **It plays better than the model of experiment 19**, but not well: between 27% and 50% of victories against two `Hunter` (27%).
7. **The last checkpoint is not weaker than the first one** by more than 10 points against two `Hunter`, because nobody learns to make peace.

**It works if** at least half of the games end, it wins more than a third of them against two `Hunter`, and there are less than 2 friends next to each unit.

## What emerged

**The games end, but the camps and the waste are back.** All the numbers are with the cap. The exam has 192 games for each question, except for the games against itself, which are 48. Only the last column has learnt with the cap:

| | Experiment 19 | The final `careful` of experiment 20 | This model |
|---|---|---|---|
| Reward | `energy` | `careful`: an order always costs | `energy` |
| Games against itself that end within 300 rounds | 33% | 90% | **88%** |
| Victories against two `Aggressive` | 15% | **42%** | 22% |
| Victories against two `Hunter` | 24% | **42%** | 26% |
| Units after 20 rounds, against two `Hunter` | 4.6 | 6.7 | 5.3 |
| Six units catch a lone one that plays as they do | 94% | 99% | 88% |
| Friends next to each unit | 3.35 | **1.92** | 3.05 |

What they do in 48 other games against themselves, up to 300 rounds:

| | Experiment 19 | The final `careful` | This model |
|---|---|---|---|
| Games that end | 79% | 100% | 81% |
| Captures from a rival, for each game | 36 | 34 | 33 |
| Orders to hold | 55% | 73% | 57% |
| After round 20: orders that cost energy and go towards a friend | 64% | **8%** | 53% |
| After round 20: rounds with more orders than energy | 8.0% | 2.7% | 7.3% |
| Points of energy for each unit, in teams of five or more | 0.84 | 0.92 | 0.87 |

**The model that had made peace is the best player of the capped game**, although it has never learnt with the cap. Alone against two copies of this model, it has the most units at the end in 62% of 96 games. The opposite happens in 9%. Chance would be 33%. Against two copies of the current model of the module, this one leads 49% of the games.

**Most of the useless orders are free.** After round 20, a team of five units or more has a full stash at the end of 61% of its rounds. In those rounds the reward counts no energy, and 59% of the orders to go are towards a friend. In the other rounds they are 47%. So the free rounds contain 61% of all the useless orders, but the price does not stop them in the others either.

**A full stash does not make them stay still.** When the same situations are shown to this model with different energy, away from the rivals it holds 79% of the times if it believes to be poor, and 46% if it believes that the stash is full.

**When a game does not end, two camps stand in front of each other.** Nine games out of 48 were not over after 300 rounds. In eight of them both players had at least 7 units, such as 22 and 21, and in the other one 33 and 1. In the game `standoff`, 26 units and 14 stay in front of each other from round 98 to round 340, without a single capture.

The strength did not grow: against two `Hunter` it was 23%, 30%, 14%, 21% and 26% at the five checkpoints.

The predictions:
1. **Right.** 88%.
2. **Right.** 33 captures, and 57% of the orders are to hold.
3. **Right.** 0.87.
4. **Right.** 53%.
5. **Right.** 3.05.
6. **Wrong.** 26%: it is as weak as the model of experiment 19.
7. **Right.** 26% at the end, and 23% after 50 epochs.

**Only one of the three conditions is met**: the games end, but it does not win more than a third of them against two `Hunter`, and there are 3 friends next to each unit.

## What it means
- **The cap keeps its promise about the peace**, also after a training: nobody learnt to sit on a full stash forever.
- **It does not make the units leave the camp.** The product owner hoped that the room for more energy would send them to look for other units. It pays too little: a capture makes room for one point, which is worth 0.01, while the capture itself is worth 0.5.
- **The reward decides how well they play, and the cap decides if they fight.** With the cap, the two models that learnt with the reward `energy` are weak, and they waste half of their orders or more. The one that learnt with `careful` wastes 8% and wins. Its only fault was the peace, and the cap removes it.
- **A price that is sometimes zero teaches little.** A unit does not know if the stash will be full at the end of the round, so it cannot tell when an order is free. This is an explanation, and it has not been tested.
- **What to try next**: train one model with the cap and the reward `careful`, where an order always costs. It can fail in a clear way: with a full stash holding costs nothing and going always does, so the peace could come back.
- **Each model was trained once.** The differences with `careful` are large, those with experiment 19 are not.

## How to repeat it
From the folder `python`, `python -m minrts.train_ppo --name cap module=energy cap=true`: 250 epochs, 49 minutes at low priority. The exam: `python -m minrts.exam <model> module=energy cap=true`. The scripts of the other tables are not published yet.
