# 8. Majority

*2026-12-30. One model trained, not adopted. The rule became the default later, for other reasons: see "Rules of the game" in the decisions log of [ARCHITECTURE.md](../../../../docs/ARCHITECTURE.md).*

## Question
If an attack needs more units than the defence, do the units learn to attack together, without any change to the reward?

## Wanted behaviour
Defended units captured by superior numbers, and more captures with two or more attackers. The reward does not mention either of them.

## Reward
The one of the [baseline](../1-baseline/README.md). All those who attack together are paid, and with this rule the second attacker can be the one that makes the attack succeed. The rule is `majority.js` in [7. Ideas for new rules](../7-ideas-for-rules/README.md). The sight is the standard one, two steps.

## What emerged

**No cooperation.** Three equal players that follow this rule, 12 games stopped after 300 rounds, average for each game:

| | Baseline, which has never learnt the rule | The new model |
|---|---|---|
| Captures from a rival | 36.8 | 28.1 |
| Made by two or more attackers | 12.8 (35%) | 9.2 (33%) |
| Of a defended unit, by superior numbers | 0.4 | 0.2 |
| Games won by somebody | 0 of 12 | 1 of 12 |

- **It hunts as badly as before**: a lone unit of its own kind was caught once out of 40 hunts by three hunters, and once by six. Six of them never caught the baseline, out of 40 hunts.
- **It is not clearly stronger.** In 24 games against two baselines it was leading at the end of 11, where 8 would be chance.

**Why: a unit does not need its friends to be safe.** What happened to the 17,131 units that were attacked in those 12 games:

| What happened to the attacked unit | Share |
|---|---|
| It stepped away | 50.7% |
| It attacked its own attacker, so both were stopped | 45.2% |
| A friend defended it | 2.1% |
| It was captured | 2.0% |

The rule decides only the attacks against a defended unit, and they are too rare for a model to learn from them.

## What it means
- **The attacks fail because of what a unit can do alone**, not because of the defences. Stepping away works against any number of attackers, unless somebody takes the same cell, and attacking back works against a single one. Both cost nothing.
- **A rule for cooperation must touch one of these two.** The first one is also the only choice of the rules that does not come from the any-order principle: whoever leaves is faster than whoever attacks (see [ARCHITECTURE.md](../../../../docs/ARCHITECTURE.md)).
- **The majority is not a bad rule**: it could matter once the units have a reason to stand still, such as a place worth holding.

The model was trained once, and on a small difference such as 11 games against 8 nothing can be said.

## How to repeat it
These instructions belong to the commit `5d46e1b`: see "Which code they followed" in [EXPERIMENTS.md](../../../../docs/EXPERIMENTS.md).

From the folder `python`, `python -m minrts.train_ppo --output recordings/majority rules=../experiments/7-ideas-for-rules/majority.js`: 250 epochs, 46 minutes at low priority on a busy computer. The scripts that measured the behaviours are not published yet.
