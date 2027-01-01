# EXPERIMENTS.md

The research question of the project is: **which minimum set of rules makes a tactic emerge by itself?** This document tells what has been found so far. Each experiment is about one module, so it is in the folder `experiments/` of that module: the behaviour that was wanted, the reward that was chosen and why, what has really emerged, and the trained model if there is one. The numbers go on from one module to the next, because the experiments tell a single story.

**The answer so far**, in three lines:
- **Flanking** needs one rule: each unit looks in one direction. **Ambushes**, and games that end, need one more: each unit sees only ahead.
- **Cooperation in an attack** has not emerged from any rule yet. Only some rewards have taught it, and those models play worse.
- **Dividing the work** between whoever fights and whoever waits has emerged in part, in the module `energy`. It makes the players wait, and it takes little to make them wait forever, unless the energy has a cap.

## The experiments

| Experiment | Module | Wanted behaviour | Did it emerge? |
|---|---|---|---|
| [1. Baseline](../modules/standard/experiments/1-baseline/README.md) | `standard` | Units that expand, stay together and win, taught by nothing but the outcome of their own actions | **Partly.** They capture, they defend each other and they beat the computer players. They do not cooperate in an attack |
| [2. Coordination](../modules/standard/experiments/2-coordination/README.md) | `standard` | None, it is a test: do the rules reward the players that cooperate? | **Yes, they do.** Whoever closes the ways out catches a lone unit, whoever just chases it does not. So the baseline misses something that pays |
| [3. Recogniser](../modules/standard/experiments/3-recogniser/README.md) | `standard` | A model that finds the good positions by watching a game | **Mostly.** It sees more than the number of units, and it recognises a coordinated team. It does not know the names of the tactics |
| [4. Shared reward](../modules/standard/experiments/4-shared-reward/README.md) | `standard` | Units that help a friend to capture, by closing the ways out | **Yes, but at a high price.** They cooperate, and they play much worse |
| [5. Short sight](../modules/standard/experiments/5-short-sight/README.md) | `standard` | None, it is a test: what changes if the units see more, or less, than two steps away? | **The games end**, but only until the players learn to live with it: see the next one. Without any sight, cooperating is useless |
| [6. One-step sight](../modules/standard/experiments/6-one-step-sight/README.md) | `standard` | Games that end, with units that make up for what they do not see | **No.** The last units learn to never stand still, and the hunters do not learn to cooperate |
| [7. Ideas for new rules](../modules/standard/experiments/7-ideas-for-rules/README.md) | `standard` | None, they are tests: a cost for whoever fails, units that look in one direction, groups that are enclosed, and attacks decided by the majority | **The cost makes the counterattack possible.** An enclosed group needs no new rule: with the unanimity it can already defend itself forever |
| [8. Majority](../modules/standard/experiments/8-majority/README.md) | `standard` | Units that attack together, because an attack needs more units than the defence | **No.** Only 2% of the attacked units are defended by a friend: the others save themselves alone, by stepping away or by attacking back |
| [9. Necessary friends](../modules/standard/experiments/9-necessary-friends/README.md) | `standard` | Units that close the ways out, and that still beat the computer players | **The first one, yes.** Six units catch a lone one in half of the hunts, instead of never. But the model plays worse |
| [10. Shared capture](../modules/standard/experiments/10-shared-capture/README.md) | `standard` | The same, without losing strength: a capture is worth the same in total | **No, but the reason is clear.** The units that stay together expand too slowly at the start of the game |
| [11. Facing](../modules/facing/experiments/11-facing/README.md) | `facing` | Flanking: it matters which side a unit is attacked from | **Yes, for the scripted players.** Whoever flees must be met from the front, whoever fights must be attacked from behind |
| [12. Learning to flank](../modules/facing/experiments/12-learning-to-flank/README.md) | `facing` | The same, learnt by the models | **Yes.** With only one cell ahead, 97% of the captures come from behind, and a third unit breaks the duels. The last units still run away |
| [13. Corrected reward](../modules/standard/experiments/13-corrected-reward/README.md) | `standard` | The same as the baseline, without a mistake in its reward | **It plays worse**, and not by chance: see the next one |
| [14. Equal trainings](../modules/standard/experiments/14-equal-trainings/README.md) | `standard` | None, it is a measure: how different are three models that were trained in the same way? | **Very little**: 4 points of victories. So the models without the mistake are really weaker |
| [15. The mistake on purpose](../modules/standard/experiments/15-mistake-on-purpose/README.md) | `standard` | The strength of the baseline, with its mistake written on purpose | **Yes, all of it.** The mistake was paying the units that go alone after an enemy, and this lesson makes them expand faster too |
| [16. Blinkers](../modules/blinkers/experiments/16-blinkers/README.md) | `blinkers` | Ambushes, scouts, and friends that watch each other's back: each unit sees only the cells where it can go | **The rule makes them possible**, and it also pays whoever never stands still. What the players learn is in the next one |
| [17. Learning to look](../modules/blinkers/experiments/17-learning-to-look/README.md) | `blinkers` | The same, learnt by the models | **The ambushes only, but the games end**, for the first time after a training: whoever flees does not see its hunter. The units spread out, and they do not watch each other's back |
| [18. Energy](../modules/energy/experiments/18-energy/README.md) | `energy` | Some units that hold in a safe place, and give the others the energy to fight | **The rule makes it possible.** A unit alone cannot run away any more, and dividing the work pays. What the players learn is in the next one |
| [19. Dividing the work](../modules/energy/experiments/19-dividing-the-work/README.md) | `energy` | The same, learnt by a model | **Partly.** The units save their energy, and whoever meets a rival fights. But they stay in camps, they waste more than half of the energy among themselves, and they play badly |
| [20. Spending with care](../modules/energy/experiments/20-spending-with-care/README.md) | `energy` | Units that do not waste their energy, and that leave the camp | **They spend with care, and then they make peace.** With a price on every order the waste disappears, but the games do not end any more. Without any reward for the energy the camps are still there |
| [21. A cap on the energy](../modules/energy/experiments/21-a-cap-on-the-energy/README.md) | `energy` | Players that leave the camp, because nobody can have more energy than units | **The peace is over, the camps are not.** The same players that never fought now end nearly all their games. What the players learn is in the next one |
| [22. Learning with the cap](../modules/energy/experiments/22-learning-with-the-cap/README.md) | `energy` | The same, learnt by a model | **No.** Nobody makes peace and the games end, but the units are back in their camps and they waste half of their orders. The model that had made peace plays better with the cap than the one that has learnt with it |

## What we know so far

**About the tactics**
1. **Cooperation pays, and no special rule is needed.** Three scripted units that close the ways out catch a lone unit most of the times, while thirty trained ones let it go. With the unanimity, a gate and a group with one unit in the middle can also be defended forever. With the majority they fall, if the attackers are more.
2. **It does not emerge by itself.** What the units learn depends on who gets the reward of a capture. If it is only for the attackers, nobody helps them.
3. **It can be learnt, if the reward recognises who was necessary.** Paying everybody nearby gives some cooperation, and paying only those without whom the capture would have failed gives more: the units learn to close the ways out, although nobody tells them. In both cases the model becomes weaker against the computer players.
4. **To stay together and to expand are in conflict.** The units that have learnt to cooperate gather the neutral units more than twice as slowly, even without any rival. Against themselves nobody notices, but a fast opponent is already ahead at round 20.
5. **To flee is easier to learn than to hunt.** One unit alone can learn how to flee, while a hunt needs many units that learn their part at the same time. This is why the games do not end: the leader has thirty units, and it cannot catch the last one. The exception is finding 12.
6. **More holes do not teach how to use them.** The model trained on maps full of holes uses the chokepoints less than the others.
7. **Going after the enemy must be paid, not only capturing it.** With a reward for the captures only, the units attack less and expand more slowly. A mistake in the older reward was paying some of the pursuits, and it is the reason why the baseline is strong.

**About the rules**

8. **A shorter sight is not enough to make the games end.** It does with players that are not used to it, but not after a training.
9. **A unit saves itself alone, for free.** 96% of the attacks fail because the target steps away or attacks back, so nobody needs a friend. A rule about the defences, such as the majority, changes too little. A rule for cooperation must touch what a unit can do alone.
10. **A cost for whoever fails makes the counterattack possible.** It is small and fair, and it touches the attacks back. No model has been trained with it.
11. **A direction makes the units flank, without any reward for it.** It is the first attacking tactic that emerged by itself. With only one cell ahead, an enemy in front also holds a unit in place, until somebody else arrives from behind. With three cells ahead there is always a way out, and the flank is worth little.
12. **If the units see only ahead, the games end, also after a training.** To flee, a unit must know from whom. With one cell ahead 97% of the captures come from somebody that the player was not seeing, with three 61%. The units do not cooperate more: they spread out.
13. **If each step has a price, a lone unit cannot flee.** With a stash of energy that only the units on hold can fill, it must rest as often as it moves, while its hunters can take turns. After a training most of the games end, but some do not, because nobody goes to look for the last unit. The units learn to share the stash, and they stay together in camps, whatever the reward is. If nobody can have more energy than units, the players that had made peace fight again, without any new training, and those that learn with this rule do not make peace.

**About the method**

14. **A limit in a reward is a place where the players settle.** The reward of the energy stops at one point for each unit, and the stash stays there: what comes next is free, so it is wasted. The cap on the energy did not change it: most of the useless orders are given when the stash is full and they cost nothing.
15. **A price on every action is a price on war.** With a small cost for each order the units stop wasting energy, and then they stop fighting. It took two things, though: that price, and energy without limits. With a cap the same units fight again, because they had learnt to stay still only when they are rich.
16. **Playing only against itself can make a model weaker.** The players that made peace with each other won 67% of the games against two `Hunter` after 50 epochs, and 39% at the end. Examine the checkpoints too, not only the last model.
17. **A rule must be judged after a training.** The laboratory tells if a rule is fair and what it allows, not how the players will adapt to it. Twice it seemed that the games would end, with a short sight and with the directions, and twice the players learnt to survive. With the units that see only ahead it was the opposite: the assistant predicted that the games would not end, and they did.
18. **Watch the games.** Both the lack of cooperation and a mistake in the rules were found by a person who was looking at a replay, not by a test.
19. **The rule decides if the players fight, the reward decides how well they do it.** The energy shows it best, because two rules and two rewards were tried (experiments 19–22). Without a cap, a price on every order leads to peace. With the cap nobody has made peace so far, whatever the reward was. But only the units that paid for every order spend with care, go hunting and win. Those whose orders are sometimes free waste half of them, with the cap or without it. So when a module disappoints, ask first which of the two is wrong: change the rule if the players have no reason to act, and the reward if they act badly.

| How many games of a model against itself end, and how many it wins against two `Hunter` | No cap | With the cap |
|---|---|---|
| Some orders are free (reward `energy`) | 65%, 27% | 33%, 24%. If it learns with the cap: 88%, 26% |
| Every order has a price (reward `careful`) | 4%, 39% | **90%, 42%**, without having learnt with it |

Three questions are open: which principle can take the place of the mistake in the older reward, how to reward the units that help without making the model weaker, and how to catch a unit that has learnt to flee when it sees all around itself. The next steps are in [ROADMAP.md](ROADMAP.md).

## How much to trust these results

- **Each model was trained once**, and another training with the same settings would end a bit differently. Only the reward of today, on the standard rules, was tried three times (experiments 13 and 14): the three models were within 4 points in the victories, 2 units at round 20 and 6 points in the hunts: see [14. Equal trainings](../modules/standard/experiments/14-equal-trainings/README.md). It is a rough measure, but smaller differences than these mean nothing.
- The first four experiments were made with an earlier version of the rules, which had a mistake: a defence could be broken by stepping into an attacker (see "Rules of the game" in the decisions log of [ARCHITECTURE.md](ARCHITECTURE.md)). It was rare in whole games, and it could not change the hunts of a lone unit, which nobody defends.
- **The reward of the baseline had a mistake**, found on 2026-12-31. A unit was paid for a capture also when its target had stepped away, if the unit took the place of the target and there was a friend just beyond it. When the baseline plays against itself, that was 17.5% of the captures that it was paid for (461 out of 2,629). With the directions it was 0.4%.
  - The same code was in experiments 1, 8, 9, 11 and 12, and in two models of experiment 6. Experiments 4 and 10, and the model `shared` of experiment 6, had replaced it. So the comparisons between 1, 8 and 9 are fair, while 4 and 10 changed two things at once: a part of their weakness may not come from the cooperation.
  - The mistake was useful: without it, three trainings out of three gave a weaker model, and with the mistake written on purpose the strength came back. See [15. The mistake on purpose](../modules/standard/experiments/15-mistake-on-purpose/README.md).

## Which code they followed

Experiments 1–12 were made before the game was split into modules. Their commands, their patches (`changes.patch`) and their files of rules belong to **the commit `5d46e1b`**, and they do not work with the project of today: run `git checkout 5d46e1b` before repeating them exactly, and `git checkout main` to come back. At that time all the experiments were in the folder `experiments/`, the rules were in `src/server/rules.js`, the option `rules` chose another file, the trained model was `python/ppo_model.pt`, and the direction of the units was the option `front`, off by default (`front=6`).

The commands from the 13th experiment on belong to the project of today. The standard rules and those of the directions have not changed since then, so the older questions can be asked today too, without any patch:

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

Create the folder `modules/<name>/experiments/<next number>-<title>/`, in the module that the experiment is about, and a `README.md`. Its first line has the date, and it tells if any model was trained and if it was adopted. These are its sections:

| Section | What it tells |
|---|---|
| **Question** | What nobody knows yet |
| **Wanted behaviour** | What we hope for, without putting it in the reward |
| **Reward** | What is paid, to whom, and why. None, if nobody learns |
| **Predictions** | What we expect, with numbers that can prove it wrong. Write them **before** the training, and never change them. The first eleven experiments do not have them |
| **What emerged** | The measures, then the outcome of each prediction. Report the failures too |
| **What it means** | What has been learnt, how much to trust it, and what to try next. If it is tried later, add a link |
| **How to repeat it** | The commands, and how long they take |

For **What emerged**, start from the table of the exam (`python -m minrts.exam`, see "Examining a model" in [README.md](../README.md)): it is the same for all the models. The results of a training are in the folder `trainings/` of its module, which git ignores: copy the model (`ppo_model.pt`) and its `metrics.json`, which contains the options, the reward and the fingerprint of the module. If there are many models, each one has its own folder. Then add the experiment to the table above and to the README of its module, and update "What we know so far". If a game is worth watching, give it a name and put it among the recordings of the module.

New rules and new rewards belong to a module, so an experiment needs no patch: write the name of the module, its version and its options. If a rule or a reward is only a test, its module stays in the folder of the experiment, and not in `modules/`: whoever repeats the experiment copies it there.
