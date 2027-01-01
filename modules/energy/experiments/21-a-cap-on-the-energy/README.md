# 21. A cap on the energy

*2027-01-01. Tests without any training. The rule was proposed by the product owner.*

## Question
In [20. Spending with care](../20-spending-with-care/README.md) the players sat on a pile of energy that nobody would ever spend. Maybe they stay in camps because the energy grows without limits, and that is enough to feel rewarded. What happens if a player can never have more energy than units?

With the option `cap=true`, at the end of each round the energy of a player comes down to the number of its units, if it is more. The limit changes at every round: whoever captures can save more, and whoever loses units loses energy too.

## Wanted behaviour
Players that leave the camp to look for other units, because a full stash is wasted and only more units make room for more energy. None of this can be learnt here: these tests only tell if the rule gives it a reason to exist.

## Reward
None. The players are scripted, or they are the trained models of the experiments 19 and 20, which have learnt without the cap.

## Predictions
Written on 2027-01-01, before any test.
1. **It is fair**, and the unique outcome of a round is safe: the cap is applied to a sum, so the sequence of the units does not matter.
2. **A lone unit is as weak as before**: `Rush` catches it in more than 95% of the games on `pincer`.
3. **The games of `Hunter` do not change**: at least 33 games out of 40 end (36), because whoever always attacks never saves much.
4. **To wait is worth less.** Against two `Hunter`, `Aggressive` leads at most 8 games out of 20 (11), and `Defensive` at most 5 (9): they were winning with the energy that they had saved.
5. **The model that made peace wakes up, but only in part**: the final `careful` captures more than 20 rivals for each game (10), because it never feels rich. Its games still do not end: less than a quarter of them.
6. **The model of experiment 19 does not change much**: its stash was already at about a point for each unit.

## What emerged

**The rule is fair**, and a lone unit is still lost on open ground: `Rush` and `Surround` catch it in all the games on `pincer`.

**The model that made peace goes back to war.** It is the final `careful` of experiment 20, with the same seeds, and only the cap is new. The first five rows are 48 games against itself up to 300 rounds. The others come from the exam: 48 games against itself, and 192 for each of the other questions.

| The final `careful` | Without the cap | With the cap |
|---|---|---|
| Games that end | 0% | **100%**, after 100 rounds on average |
| Captures from a rival, for each game | 10 | **34** |
| Orders to hold | 94% | 73% |
| Rounds in which a team of five or more does nothing | 53% | **1.5%** |
| Points of energy for each unit, in teams of five or more | 113 | 0.92 |
| Games against itself that end, in the exam | 4% | **90%** |
| Victories against two `Aggressive` | 3% | **42%** |
| Victories against two `Hunter` | 39% | 42% |
| Six units catch a lone one that plays as they do | 16% | **99%** |
| Friends next to each unit | 2.12 | 1.92 |

One of its games shows it best. In `peace`, two players with 16 units each did not capture anybody in 400 rounds. The same three players, from the same start and with the cap, make 57 captures, and one of them wins after 256 rounds: see `no-more-peace` in [the games to watch](../../README.md).

**The other models change less, and not always for the better.** Each cell is without the cap, then with it:

| | Experiment 19 | `careful`, after 50 epochs | `attackers` |
|---|---|---|---|
| Games that end | 83% → 79% | 33% → **69%** | 94% → 90% |
| Games against itself that end, in the exam | 65% → **33%** | 27% → 42% | 79% → 92% |
| Captures from a rival, for each game | 25 → 36 | 77 → 38 | 36 → 37 |
| Victories against two `Aggressive` | 15% → 15% | 31% → 28% | 8% → 9% |
| Victories against two `Hunter` | 27% → 24% | **67% → 43%** | 17% → 16% |
| After round 20: orders that cost energy and go towards a friend | 66% → 64% | 37% → 38% | 52% → 54% |
| Friends next to each unit | 3.26 → 3.35 | 2.70 → 2.63 | 2.54 → 2.34 |

The model of the module loses a part of its strength against `Hunter`. Maybe it was saving a lot before each battle, but this was not measured. With the cap it is still above chance, by little.

**The explanation: whoever believes to be rich stays still.** The same situations, taken from 12 games after round 20, were shown to a model many times, and only the energy that it believes to have was changed. This is how often it holds, when no rival is next to it:

| Energy for each unit | Less than ¼ | ¼ | ½ | 1 | 2 or more |
|---|---|---|---|---|---|
| The final `careful` | 86% | 80% | 71% | **62%** | **85%** |
| The model of experiment 19 | 75% | 73% | 57% | 32% | 14% |

Both models save when they are poor, and they go when they have enough. But beyond two points for each unit the one of experiment 19 goes even more, because its orders become free, while `careful` stops. Without the cap `careful` is that rich in 96% of the cases, and with the cap never. So it is always in the state where it goes the most: 38% of its orders instead of 15%. Next to a rival there is no such difference: with a point for each unit or more, both models always fight there.

**To wait is worth less for the scripted players too.** Out of 20 games against two `Hunter`, `Aggressive` leads 8 instead of 11, and `Defensive` 6 instead of 9. Nothing changes for `Hunter`, because it never saves more than it has units. The differences are small, and with 20 games they could be chance.

The predictions:
1. **Right.**
2. **Right**: always.
3. **Right**: 36 games out of 40, as before.
4. **Right for `Aggressive`**, 8, **and wrong by one for `Defensive`**, 6.
5. **Half right.** More than 20 captures, yes: 34. But nearly all its games end, and not less than a quarter: the cap does much more than expected.
6. **Partly right.** Its strength and its waste are the same. But it captures more, and the two measures of how many games end do not agree.

## What it means
- **The pile of energy was keeping the peace.** The product owner was right about the piles, although the reward did not keep paying for them: it stops at one point for each unit. The units had learnt to stay still when their player is rich, and with the cap nobody is ever that rich.
- **The camps are still there.** There are about as many friends next to each unit as before. The cap ends the peace, and not yet the camps.
- **More units are worth more.** A player with 25 units can send 25 of them at once, and one with 6 only 6, however long it has waited. So 8 units cannot save 146 points any more, as in the siege of experiment 19. The sieges themselves are still possible: see the next experiment.
- **A full stash is an invitation to go.** Whatever comes next is lost, so up to half of the units can go at every round for free. That is the opposite of an endless saving.
- **These players have never learnt with the cap**, so a training is needed. What they know about a full stash comes from games where it was only a step towards a bigger one. They could learn to sit on it instead. Or they could waste the free half among friends, as in experiment 19.
- **What to try next**: train one model for 250 epochs with the cap and the reward `energy`. In that reward a full stash is worth nothing more, and whoever captures makes room for more. **It was done**: see [22. Learning with the cap](../22-learning-with-the-cap/README.md).

## How to repeat it
`node lab.js module=energy cap=true` compares it with `standard`, and `python -m minrts.exam <model> module=energy cap=true` is the exam. The scripts of the other tables are not published yet.
