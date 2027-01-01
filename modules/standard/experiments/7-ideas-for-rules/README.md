# 7. Ideas for new rules

*2026-12-29, and 2026-12-30 for the majority. Tests without any training.*

Afterwards, the majority became the default of the game. Here "standard rules" are those of that time, now `majority=false`.

## Question
Three ideas could make new tactics convenient: a cost for whoever fails, a direction in which each unit looks, and a reward for whoever encloses a group. What does each one change? Is it needed at all?

## Wanted behaviour
- **Cost**: a defence becomes an occasion to counterattack. Today a failed attack costs nothing, so a good defence gains nothing.
- **Direction**: flanking. A unit takes time to turn, so it matters which side it is attacked from.
- **Enclosure**: surrounding a group is worth the effort. Perhaps no rule is needed, because the ring outside always has more units than the border of the group.

## Reward
None, because nobody learns. The players are scripted, or they follow the [baseline](../1-baseline/README.md), which has never seen these rules.

## The rules

| File | Rule | Is it fair? |
|---|---|---|
| `rest-after-denial.js` | Whoever failed to move or to attack must rest for one round. A defence that nobody needed is denied too, but it costs nothing | Yes |
| `facing.js`, now the options `majority=false front=3 turn=1` | Each unit looks in one of the six directions. At each round it turns by one sextant at most, then it can step ahead. The commands do not change: whoever is told to go back starts to turn | Left and right are not equal: whoever must go straight back always turns clockwise |
| `majority.js` | An attack succeeds if the attackers are more than the defenders and the rival attackers together. It is the any-order principle with "more than half of the orders" instead of "all": see "The exact definition" in [ARCHITECTURE.md](../../../../docs/ARCHITECTURE.md) | Yes |

## What emerged

**A group can defend itself forever, if it has one unit in the middle.** Groups of 7, 19 and 37 units, on open ground, enclosed by a full ring of rivals that attack every unit of the border at each round (60 rounds, 10 games each):

| What the group does | Standard rules | With `rest-after-denial.js` |
|---|---|---|
| Nothing, or random defences | It loses everybody | It loses everybody |
| A chain: the unit in the middle defends one of the border, which defends the next one, and so on | It never loses anybody | It never loses anybody |
| The chain, then everybody attacks as soon as the attackers have failed | It loses some units, or all of them | It never loses anybody, and **it captures the whole ring** |

So 7 units are the smallest fortress on open ground. A group without anybody in the middle always falls: its chain would be a circle, which is denied. Enclosing a group pays only if the group is badly organised.

**A cost for the failures makes the counterattack possible**, as the last line shows. It matters whether a needless defence has a cost too. If it has, a feint is enough to break a gate that is well defended: on the map `chokepoint`, two of the three plans of attack always win, and the third one wins 70% of the games. If it is free, the gate holds as today.

**With a direction, a lone unit is harder to catch**, because its hunters must turn too. Out of 40 hunts of a scripted team, up to 200 rounds, with a prey that knows the rule and hunters that do not:

| Hunters | Standard rules | With `facing.js` |
|---|---|---|
| 2 | 15 | 8 |
| 3 | 36 | 17 |
| 4 | 39 | 22 |
| 6 | 40 | 33 |

**The games of the baseline end.** Games won by somebody within 300 rounds, out of 10:

| Standard rules | `facing.js` | `rest-after-denial.js` | The same, but a needless defence has a cost too |
|---|---|---|---|
| 0 | 10 | 8 | 10 |

**With the majority, numbers beat organisation.** The enclosed groups that defend themselves forever always fall, even with the chain. On the map `chokepoint`, the gate falls after about 6 rounds of `Rush`, instead of never. The games of the baseline do not end (0 out of 10), because a lone unit has no defenders anyway.

## What it means
- **The majority is the best candidate for cooperation**: the second attacker is often what makes an attack succeed, and the reward of the baseline already pays all the attackers. The risk is that whoever leads wins too easily. **After a training** no cooperation emerged: see [8. Majority](../8-majority/README.md).
- **The cost is the best candidate for the counterattack**: it is a small rule, it is fair, and it gives a reason to defend. A needless defence should be free, because the cost is for failing, not for being careful.
- **No rule is needed to defend an enclosed group.** How to defend a group, and how to break its chain, are tactics that the rules already contain. Nobody has learnt them yet.
- **The direction is the best candidate for flanking, but these tests do not prove it**: no player tried to attack from behind on purpose.
- **Do not trust the last table too much.** With a short sight the games ended too, until the players learnt it: see [6. One-step sight](../6-one-step-sight/README.md). Only a training can tell.

## How to repeat it
These instructions belong to the commit `5d46e1b`: see "Which code they followed" in [EXPERIMENTS.md](../../../../docs/EXPERIMENTS.md).

From the root of the project, `node lab.js rules=experiments/7-ideas-for-rules/rest-after-denial.js`, or another file. They are copies of `src/server/rules.js`: `rest-after-denial.js` has one rule more, after the `Sight`, while `majority.js` changes the rule `Attacks`. The laboratory tells about the fairness, the gate and the whole games. The scripts of the groups and of the hunts are not published yet.
