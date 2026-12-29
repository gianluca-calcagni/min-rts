# EXPERIMENTS

The research question of the project is: **which minimum set of rules makes a tactic emerge by itself?** This folder tells what has been found so far. Each experiment has its own subfolder, with the behaviour that was wanted, the reward that was chosen and why, what has really emerged, and the trained model if there is one.

| Experiment | Wanted behaviour | Did it emerge? |
|---|---|---|
| [1. Baseline](1-baseline/README.md) | Units that expand, stay together and win, taught by nothing but the outcome of their own actions | **Partly.** They capture, they defend each other and they beat the computer players. They do not cooperate in an attack |
| [2. Coordination](2-coordination/README.md) | None, it is a test: do the rules reward the players that cooperate? | **Yes, they do.** Whoever closes the ways out catches a lone unit, whoever just chases it does not. So the baseline misses something that pays |
| [3. Recogniser](3-recogniser/README.md) | A model that finds the good positions by watching a game | **Mostly.** It sees more than the number of units, and it recognises a coordinated team. It does not know the names of the tactics |
| [4. Shared reward](4-shared-reward/README.md) | Units that help a friend to capture, by closing the ways out | **Yes, but at a high price.** They cooperate, and they play much worse |
| [5. Short sight](5-short-sight/README.md) | None, it is a test: what changes if the units see more, or less, than two steps away? | **The games end**, but only until the players learn to live with it: see the next one. Without any sight, cooperating is useless |
| [6. One-step sight](6-one-step-sight/README.md) | Games that end, with units that make up for what they do not see | **No.** The last units learn to never stand still, and the hunters do not learn to cooperate |
| [7. Ideas for new rules](7-ideas-for-rules/README.md) | None, they are tests: a cost for whoever fails, units that look in one direction, and groups that are enclosed | **The cost makes the counterattack possible.** An enclosed group needs no new rule: it can already defend itself forever |

## What we know so far

**About the tactics**
1. **Cooperation pays, with the standard rules.** Three scripted units that close the ways out catch a lone unit most of the times, while thirty trained ones let it go. A gate and a group with one unit in the middle can be defended forever. No new rule is needed for that.
2. **It does not emerge by itself.** What the units learn depends on who gets the reward of a capture. If it is only for the attackers, nobody helps them.
3. **Paying everybody nearby is not the answer.** With the standard sight, the units cooperate but the model becomes weaker. With a shorter one it is not weaker, but it does not cooperate more.
4. **To flee is easier to learn than to hunt.** One unit alone can learn how to flee, while a hunt needs many units that learn their part at the same time. This is why the games do not end: the leader has thirty units, and it cannot catch the last one.
5. **More holes do not teach how to use them.** The model trained on maps full of holes uses the chokepoints less than the others.

**About the rules**

6. **A shorter sight does not make the games end.** It does with players that are not used to it, but not after a training.
7. **A cost for whoever fails is the most promising new rule**: it is small and fair, and it makes the counterattack possible. No model has been trained with it.

**About the method**

8. **A rule must be judged after a training.** The laboratory tells if a rule is fair and what it allows, not how the players will adapt to it.
9. **Watch the games.** Both the lack of cooperation and a mistake in the rules were found by a person who was looking at a replay, not by a test.

So the open question is how to reward a unit that helps, without paying those that are just passing by. The next steps are in [ROADMAP.md](../docs/ROADMAP.md).

## How much to trust these results

- Each model was trained once, and another training with the same settings could end differently. The behaviours were measured on many situations, so they are more solid than the comparisons between two models.
- The first four experiments were made with an earlier version of the rules, which had a mistake: a defence could be broken by stepping into an attacker (see "Rules of the game" in the decisions log of [ARCHITECTURE.md](../docs/ARCHITECTURE.md)). It was rare in whole games, and it could not change the hunts of a lone unit, which nobody defends.

## How to read a reward

At each round, every unit receives a number: the model learns to do more often what brings a higher sum in the long run. A model never learns what we want, it learns what we pay for: this is why each experiment explains its reward. A tactic has emerged only if the reward does not mention it.

## How to add an experiment

Create a subfolder with the next number, and a `README.md` with these sections: **Question**, **Wanted behaviour**, **Reward** (what is paid, to whom, why), **What emerged**, **What it means**, **How to repeat it**. Write what was wanted before starting the training, and report the failures too. Add the model, its `metrics.json`, and `changes.patch` if the code was different from the one of the project.
