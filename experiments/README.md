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
| [7. Ideas for new rules](7-ideas-for-rules/README.md) | None, they are tests: a cost for whoever fails, units that look in one direction, groups that are enclosed, and attacks decided by the majority | **The cost makes the counterattack possible.** An enclosed group needs no new rule: with the unanimity it can already defend itself forever |
| [8. Majority](8-majority/README.md) | Units that attack together, because an attack needs more units than the defence | **No.** Only 2% of the attacked units are defended by a friend: the others save themselves alone, by stepping away or by attacking back |
| [9. Necessary friends](9-necessary-friends/README.md) | Units that close the ways out, and that still beat the computer players | **The first one, yes.** Six units catch a lone one in half of the hunts, instead of never. But the model plays worse |
| [10. Shared capture](10-shared-capture/README.md) | The same, without losing strength: a capture is worth the same in total | **No, but the reason is clear.** The units that stay together expand too slowly at the start of the game |
| [11. Facing](11-facing/README.md) | Flanking: it matters which side a unit is attacked from | **Yes, for the scripted players.** Whoever flees must be met from the front, whoever fights must be attacked from behind |
| [12. Learning to flank](12-learning-to-flank/README.md) | The same, learnt by the models | **Yes.** With only one cell ahead, 97% of the captures come from behind, and a third unit breaks the duels. The last units still run away |

## What we know so far

**About the tactics**
1. **Cooperation pays, and no special rule is needed.** Three scripted units that close the ways out catch a lone unit most of the times, while thirty trained ones let it go. With the unanimity, a gate and a group with one unit in the middle can also be defended forever. With the majority they fall, if the attackers are more.
2. **It does not emerge by itself.** What the units learn depends on who gets the reward of a capture. If it is only for the attackers, nobody helps them.
3. **It can be learnt, if the reward recognises who was necessary.** Paying everybody nearby gives some cooperation, and paying only those without whom the capture would have failed gives more: the units learn to close the ways out, although nobody tells them. In both cases the model becomes weaker against the computer players.
4. **To stay together and to expand are in conflict.** The units that have learnt to cooperate gather the neutral units more than twice as slowly, even without any rival. Against themselves nobody notices, but a fast opponent is already ahead at round 20.
5. **To flee is easier to learn than to hunt.** One unit alone can learn how to flee, while a hunt needs many units that learn their part at the same time. This is why the games do not end: the leader has thirty units, and it cannot catch the last one.
6. **More holes do not teach how to use them.** The model trained on maps full of holes uses the chokepoints less than the others.

**About the rules**

7. **A shorter sight does not make the games end.** It does with players that are not used to it, but not after a training.
8. **A unit saves itself alone, for free.** 96% of the attacks fail because the target steps away or attacks back, so nobody needs a friend. A rule about the defences, such as the majority, changes too little. A rule for cooperation must touch what a unit can do alone.
9. **A cost for whoever fails makes the counterattack possible.** It is small and fair, and it touches the attacks back. No model has been trained with it.
10. **A direction makes the units flank, without any reward for it.** It is the first attacking tactic that emerged by itself. With only one cell ahead, an enemy in front also holds a unit in place, until somebody else arrives from behind. With three cells ahead there is always a way out, and the flank is worth little.

**About the method**

11. **A rule must be judged after a training.** The laboratory tells if a rule is fair and what it allows, not how the players will adapt to it. Twice it seemed that the games would end, with a short sight and with the directions, and twice the players learnt to survive.
12. **Watch the games.** Both the lack of cooperation and a mistake in the rules were found by a person who was looking at a replay, not by a test.

Two questions are open: how to reward the units that help without making the model weaker, and how to catch a unit that has learnt to flee. The next steps are in [ROADMAP.md](../docs/ROADMAP.md).

## How much to trust these results

- Each model was trained once, and another training with the same settings could end differently. The behaviours were measured on many situations, so they are more solid than the comparisons between two models.
- The first four experiments were made with an earlier version of the rules, which had a mistake: a defence could be broken by stepping into an attacker (see "Rules of the game" in the decisions log of [ARCHITECTURE.md](../docs/ARCHITECTURE.md)). It was rare in whole games, and it could not change the hunts of a lone unit, which nobody defends.

## Which rules they followed

An attack can be resolved in two ways: see "The any-order principle" in [ARCHITECTURE.md](../docs/ARCHITECTURE.md). Experiments 1–7 followed the unanimity, which was the only way until then: to repeat them, **add the option `majority=false`** to their commands. Where they say "standard rules", they mean that. The experiments from the 8th on followed the majority, which is the default now. The direction of the units is off, unless an experiment says otherwise. The rules in the folder of experiment 7 are complete copies made at that time, so they ignore the option.

## How to read a reward

At each round, every unit receives a number: the model learns to do more often what brings a higher sum in the long run. A model never learns what we want, it learns what we pay for: this is why each experiment explains its reward. A tactic has emerged only if the reward does not mention it.

## How to add an experiment

Create a subfolder with the next number, and a `README.md` with these sections: **Question**, **Wanted behaviour**, **Reward** (what is paid, to whom, why), **What emerged**, **What it means**, **How to repeat it**. Write what was wanted before starting the training, and report the failures too. Add the model, its `metrics.json`, and `changes.patch` if the code was different from the one of the project.
