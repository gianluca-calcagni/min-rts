# EXPERIMENTS.md

The research question of the project is: **which minimum set of rules makes a tactic emerge by itself?** This document tells what has been found so far. Each experiment is about one module, so it is in the folder `experiments/` of that module: the behaviour that was wanted, the reward that was chosen and why, what has really emerged, and the trained model if there is one. The numbers go on from one module to the next, because the experiments tell a single story.

| Experiment | Wanted behaviour | Did it emerge? |
|---|---|---|
| [1. Baseline](../modules/standard/experiments/1-baseline/README.md) | Units that expand, stay together and win, taught by nothing but the outcome of their own actions | **Partly.** They capture, they defend each other and they beat the computer players. They do not cooperate in an attack |
| [2. Coordination](../modules/standard/experiments/2-coordination/README.md) | None, it is a test: do the rules reward the players that cooperate? | **Yes, they do.** Whoever closes the ways out catches a lone unit, whoever just chases it does not. So the baseline misses something that pays |
| [3. Recogniser](../modules/standard/experiments/3-recogniser/README.md) | A model that finds the good positions by watching a game | **Mostly.** It sees more than the number of units, and it recognises a coordinated team. It does not know the names of the tactics |
| [4. Shared reward](../modules/standard/experiments/4-shared-reward/README.md) | Units that help a friend to capture, by closing the ways out | **Yes, but at a high price.** They cooperate, and they play much worse |
| [5. Short sight](../modules/standard/experiments/5-short-sight/README.md) | None, it is a test: what changes if the units see more, or less, than two steps away? | **The games end**, but only until the players learn to live with it: see the next one. Without any sight, cooperating is useless |
| [6. One-step sight](../modules/standard/experiments/6-one-step-sight/README.md) | Games that end, with units that make up for what they do not see | **No.** The last units learn to never stand still, and the hunters do not learn to cooperate |
| [7. Ideas for new rules](../modules/standard/experiments/7-ideas-for-rules/README.md) | None, they are tests: a cost for whoever fails, units that look in one direction, groups that are enclosed, and attacks decided by the majority | **The cost makes the counterattack possible.** An enclosed group needs no new rule: with the unanimity it can already defend itself forever |
| [8. Majority](../modules/standard/experiments/8-majority/README.md) | Units that attack together, because an attack needs more units than the defence | **No.** Only 2% of the attacked units are defended by a friend: the others save themselves alone, by stepping away or by attacking back |
| [9. Necessary friends](../modules/standard/experiments/9-necessary-friends/README.md) | Units that close the ways out, and that still beat the computer players | **The first one, yes.** Six units catch a lone one in half of the hunts, instead of never. But the model plays worse |
| [10. Shared capture](../modules/standard/experiments/10-shared-capture/README.md) | The same, without losing strength: a capture is worth the same in total | **No, but the reason is clear.** The units that stay together expand too slowly at the start of the game |
| [11. Facing](../modules/facing/experiments/11-facing/README.md) | Flanking: it matters which side a unit is attacked from | **Yes, for the scripted players.** Whoever flees must be met from the front, whoever fights must be attacked from behind |
| [12. Learning to flank](../modules/facing/experiments/12-learning-to-flank/README.md) | The same, learnt by the models | **Yes.** With only one cell ahead, 97% of the captures come from behind, and a third unit breaks the duels. The last units still run away |
| [13. Corrected reward](../modules/standard/experiments/13-corrected-reward/README.md) | The same as the baseline, without a mistake in its reward | **It plays worse**, and not by chance: see the next one |
| [14. Equal trainings](../modules/standard/experiments/14-equal-trainings/README.md) | None, it is a measure: how different are three models that were trained in the same way? | **Very little**: 4 points of victories. So the models without the mistake are really weaker |
| [15. The mistake on purpose](../modules/standard/experiments/15-mistake-on-purpose/README.md) | The strength of the baseline, with its mistake written on purpose | **Yes, all of it.** The mistake was paying the units that go alone after an enemy, and this lesson makes them expand faster too |

## What we know so far

**About the tactics**
1. **Cooperation pays, and no special rule is needed.** Three scripted units that close the ways out catch a lone unit most of the times, while thirty trained ones let it go. With the unanimity, a gate and a group with one unit in the middle can also be defended forever. With the majority they fall, if the attackers are more.
2. **It does not emerge by itself.** What the units learn depends on who gets the reward of a capture. If it is only for the attackers, nobody helps them.
3. **It can be learnt, if the reward recognises who was necessary.** Paying everybody nearby gives some cooperation, and paying only those without whom the capture would have failed gives more: the units learn to close the ways out, although nobody tells them. In both cases the model becomes weaker against the computer players.
4. **To stay together and to expand are in conflict.** The units that have learnt to cooperate gather the neutral units more than twice as slowly, even without any rival. Against themselves nobody notices, but a fast opponent is already ahead at round 20.
5. **To flee is easier to learn than to hunt.** One unit alone can learn how to flee, while a hunt needs many units that learn their part at the same time. This is why the games do not end: the leader has thirty units, and it cannot catch the last one.
6. **More holes do not teach how to use them.** The model trained on maps full of holes uses the chokepoints less than the others.
7. **Going after the enemy must be paid, not only capturing it.** With a reward for the captures only, the units attack less and expand more slowly. A mistake in the older reward was paying some of the pursuits, and it is the reason why the baseline is strong.

**About the rules**

8. **A shorter sight does not make the games end.** It does with players that are not used to it, but not after a training.
9. **A unit saves itself alone, for free.** 96% of the attacks fail because the target steps away or attacks back, so nobody needs a friend. A rule about the defences, such as the majority, changes too little. A rule for cooperation must touch what a unit can do alone.
10. **A cost for whoever fails makes the counterattack possible.** It is small and fair, and it touches the attacks back. No model has been trained with it.
11. **A direction makes the units flank, without any reward for it.** It is the first attacking tactic that emerged by itself. With only one cell ahead, an enemy in front also holds a unit in place, until somebody else arrives from behind. With three cells ahead there is always a way out, and the flank is worth little.

**About the method**

12. **A rule must be judged after a training.** The laboratory tells if a rule is fair and what it allows, not how the players will adapt to it. Twice it seemed that the games would end, with a short sight and with the directions, and twice the players learnt to survive.
13. **Watch the games.** Both the lack of cooperation and a mistake in the rules were found by a person who was looking at a replay, not by a test.

Three questions are open: which principle can take the place of the mistake in the older reward, how to reward the units that help without making the model weaker, and how to catch a unit that has learnt to flee. The next steps are in [ROADMAP.md](ROADMAP.md).

## How much to trust these results

- Each model of the experiments 1–12 was trained once, and another training with the same settings would end a bit differently. Three equal trainings were within 4 points in the victories, 2 units at round 20 and 6 points in the hunts: see [14. Equal trainings](../modules/standard/experiments/14-equal-trainings/README.md). It is a rough measure, but smaller differences than these mean nothing.
- The first four experiments were made with an earlier version of the rules, which had a mistake: a defence could be broken by stepping into an attacker (see "Rules of the game" in the decisions log of [ARCHITECTURE.md](ARCHITECTURE.md)). It was rare in whole games, and it could not change the hunts of a lone unit, which nobody defends.
- **The reward of the baseline had a mistake**, found on 2026-12-31. A unit was paid for a capture also when its target had stepped away, if the unit took the place of the target and there was a friend just beyond it. When the baseline plays against itself, that was 17.5% of the captures that it was paid for (461 out of 2,629). With the directions it was 0.4%.
  - The same code was in experiments 1, 8, 9, 11 and 12, and in two models of experiment 6. Experiments 4 and 10, and the model `shared` of experiment 6, had replaced it. So the comparisons between 1, 8 and 9 are fair, while 4 and 10 changed two things at once: a part of their weakness may not come from the cooperation.
  - The mistake was useful: without it, three trainings out of three gave a weaker model, and with the mistake written on purpose the strength came back. See [15. The mistake on purpose](../modules/standard/experiments/15-mistake-on-purpose/README.md).

## Which code they followed

Experiments 1–12 were made before the game was split into modules. Their commands, their patches (`changes.patch`) and their files of rules belong to **the commit `5d46e1b`**: run `git checkout 5d46e1b` before repeating them exactly, and `git checkout main` to come back. At that time all the experiments were in the folder `experiments/`, the rules were in `src/server/rules.js`, the option `rules` chose another file, the trained model was `python/ppo_model.pt`, and the direction of the units was the option `front`, off by default (`front=6`).

The standard rules and those of the directions have not changed since then. So the same questions can be asked to the project of today, without any patch:

| Then | Today |
|---|---|
| `rules=…/majority.js` | Nothing: it is the default |
| `rules=…/one-step.js`, or another copy of the rules | A module that starts from `standard` |
| `front=3` | `module=facing front=3` |
| The patch of experiment 9 | `reward=necessary`, for a training |

The rewards of today do not contain the mistake described above. Moreover, the units gained by a player are compared with all its rivals, computer players included, while then they were compared with the other trained players only.

## Which rules they followed

An attack can be resolved in two ways: see "The any-order principle" in [ARCHITECTURE.md](ARCHITECTURE.md). Experiments 1–7 followed the unanimity, which was the only way until then: to repeat them, **add the option `majority=false`** to their commands. Where they say "standard rules", they mean that. The experiments 8–12 followed the majority, which is the default now. From the 13th on, the options are in the text and in `metrics.json`. The direction of the units is off, unless an experiment says otherwise. The rules in the folder of experiment 7 are complete copies made at that time, so they ignore the option.

## How to read a reward

At each round, every unit receives a number: the model learns to do more often what brings a higher sum in the long run. A model never learns what we want, it learns what we pay for: this is why each experiment explains its reward. A tactic has emerged only if the reward does not mention it.

## How to add an experiment

Create the folder `modules/<name>/experiments/<next number>-<title>/`, in the module that the experiment is about, and a `README.md` with these sections: **Question**, **Wanted behaviour**, **Reward** (what is paid, to whom, why), **What emerged**, **What it means**, **How to repeat it**. Write what was wanted before starting the training, and report the failures too. For **What emerged**, start from the table of the exam (`python -m minrts.exam`, see "Examining a model" in [README.md](../README.md)): it is the same for all the models. Add the model and its `metrics.json`, which contains the options, the reward and the fingerprint of the module. If there are many models, each one has its own folder. Then add a line to the table above, and update "What we know so far".

New rules and new rewards belong to a module, so an experiment needs no patch: write the name of the module, its version and its options. If a rule or a reward is only a test, its module stays in the folder of the experiment, and not in `modules/`: whoever repeats the experiment copies it there.
