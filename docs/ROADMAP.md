# ROADMAP.md

This file contains only what is still to do. What the project does today is described in ARCHITECTURE.md and DESIGN.md, and the reasons behind it are in "Decisions log" in ARCHITECTURE.md.

## Status

The game, the servers, the replay viewer, the computer players, and the connection with the AI are complete. The topic of the moment is the core purpose of the project: which rules let advanced tactics emerge by themselves, and how to recognise them. Whatever else is left has a low priority, or is on hold.

| Item | Status |
|---|---|
| Game improvements | Low priority, see "Future directions" |
| Rules of the game | Each version of the game is a module: four are ready, `standard`, `facing`, `blinkers` and `energy`. The other ideas are on hold: see "Rules" |
| Rules against stale games | The best cure found so far is the module `blinkers`: see "Stale games" |
| Training of the AI | The baseline plays well, but its units do not cooperate. In the modules `blinkers` and `energy` most of the games of the trained players end. The models that cooperate play worse. The next steps are agreed: see "Training" |

---

## Future directions

| Item | Priority | Notes |
|---|---|---|
| One board for the game and for the replays **(PO)** | Medium | `index.html` and `replay.html` already share the stylesheet, the board and the classes of the pieces (`hexBoard.js`), but each one has its own code to decide what a piece shows, so any new cue must be added twice. See "One board for two pages". |
| More room for the modules **(PO)** | Medium | What a module cannot contain yet. See "More room for the modules". |
| Related research **(PO)** | Medium | A document about who else has studied tactics that emerge from simple rules: what they found, what we can take from them, and what is new here. Unlike the two catalogues, it needs sources: each claim must have a link that somebody has opened and read. |
| Names of the other players | Low | Show each player the names of its rivals, and tell when one of them resigns or is replaced by a computer player. Today only the host knows. |
| More visual cues | Low | (a) When an enemy steps into the fog and there is only one cell where it can be, show its ghost there for one round. (b) When the player is defeated, the board loses its colours. |
| Tougher bot | Low | A new type of bot that coordinates its units: same pathfinding as the human player, attacks in pairs, defence of the threatened units. The existing bots stay as they are, so the difficulty is chosen through the option `players` of the server. |
| Units in three dimensions **(PO)** | Very low | In the module `facing` the direction of a unit matters, but a flat board does not make it intuitive for people. An isometric view, or a parallax, could show units that really rotate. |
| Breathing light | Very low | Make the board feel alive with a very slow and faint change in the glow of the pieces. It must be the same for all the factions, and it must never affect the size of the pieces. First, find out if the board feels too still without it. |
| Click and drag to set a direction | Very low | An alternative to the right-click on a target cell. It would complement the box that selects the units. |
| Optimised breadth-first search | Very low | It would find a way around the holes, by remembering the distances from each target. It is faster than the current pathfinding with many units, but slower with few: see the decisions log in ARCHITECTURE.md. A cheaper alternative is a unit that never steps straight back to the cell it comes from: with many holes, the long journeys that never arrive drop from about 8% to about 2%. |

### One board for two pages

**(PO)** The game and the replay viewer must show the same things, and they must be updated together. Some pointers:
- **One description of the board**: a plain object with the pieces, the ghosts, the cells in sight and the events of a round. The game builds it from the messages, the replay viewer from the recording. This is the only part that differs.
- **One class that draws it**, in `hexBoard.js`: today `renderPosition()` and `renderPiece()` in `replayController.js` repeat a part of what `clientSideController.js` does. What only the game has, such as the selection and the standing orders, is added on top.
- **One test that compares the two**: play a game, record it, and check that both pages give the same classes to each piece at each round, from the point of view of the same player. It can be written before the change, to protect it.

### More room for the modules

**(PO)** Each version of the game is a module (see [MODULES.md](MODULES.md)). Whatever a module cannot contain must be added to the core in a general form, and only when a module needs it:
- **Properties of the cells**, in the same way as those of the units and of the players: a footprint, a lighthouse, a place where units appear.
- **A sight that depends on who is watched**, not only on who watches. Two units may not see each other anymore, so "Zero-knowledge with fairness" must be checked again.
- **New actions**: a unit that holds could choose something, such as where to look.
- **Versions side by side.** A module has a number, but only its last version is in the folder. If an experiment needs an older one, copy the folder with another name.

---

## Rules

The laboratory (`lab.js`, see RULES_GUIDE.md) tells in about a minute what a rule causes, so many of them can be tried before choosing which ones deserve a training.

### Which sight

How far a unit sees is now a rule like the others (see RULES_GUIDE.md). A first test, without any training, is in [5. Short sight](../modules/standard/experiments/5-short-sight/README.md), and three models trained with one step are in [6. One-step sight](../modules/standard/experiments/6-one-step-sight/README.md). The standard sight is still two steps. What is left:
- **No sight at all** needs a memory in the models, otherwise a unit forgets at once what it has discovered.
- **Three steps or more** need a bigger input: today the models ignore what is farther than two steps.

### Close contact

**Saved for later (PO).** Whoever is next to a rival cannot step into another cell next to a rival. It can still attack, or step away from all of them. The rule comes from Battle for Wesnoth, and the reasons to start from it are in "Where to start" in [TACTICS.md](TACTICS.md).
- **The question**: do two hunters catch a unit that flees, when one alone cannot? It would be the first rule that makes the units attack together.
- **The work**: one module that starts from `standard`, with its tests, then the laboratory. No training for now.
- **To decide first**: if the neutral units count as rivals, and what a unit can do when a hole closes its last way out.
- **It deserves a training if** in the laboratory two hunters catch a lone unit much more often than one does, and the rule is fair.

### Ideas for new rules

**On hold (PO).** They are in order of interest, and they should be added one at a time, otherwise nobody can tell which one caused a tactic. New features should belong to the map, not to special units **(PO)**. More proposals, taken from other games, are in "Where to start" in [TACTICS.md](TACTICS.md).

| Idea | What it is | What is known |
|---|---|---|
| Leaving is not always faster | Today a unit that steps away escapes from any number of attackers. Its step could count as one voice in the contest for its cell, so that one attacker stops it and two capture it. | The best candidate for cooperation: half of the attacks fail because the target steps away (see [8. Majority](../modules/standard/experiments/8-majority/README.md)). To solve first: some contests could wait for each other, and the outcome must stay unique. |
| A cost for the denied intents **(PO)** | Whoever is denied must rest for one round. The alternative, a budget where each action has a price, is now the module [energy](../modules/energy/README.md). | A defence is also an occasion to counterattack. The rule is written, for the code of that time, in [7. Ideas for new rules](../modules/standard/experiments/7-ideas-for-rules/README.md). A defence that nobody needed is free, because by the principle it does not fail. |
| Rest after a capture | Whoever has just captured must rest for one round. | Little effect on the current players in the laboratory. |
| Lighthouse **(PO)** | Whoever is in a certain cell sees farther. | A `Sight` can already depend on the cell of the unit. The map must show where the lighthouses are. |
| Places where new units appear **(PO)** | Something worth holding, so that it pays to expand and to raid. | The number of units is constant today, and the speed of the game depends on it. |
| Enclosure | As in Go, a group without any free cell around it is captured. | Probably not needed. With the unanimity an enclosed group can defend itself forever, if it is well organised. With the majority it falls, if the attackers are more. See [7. Ideas for new rules](../modules/standard/experiments/7-ideas-for-rules/README.md). |

### Five more ideas

**No priority yet (PO).** They were proposed by the assistant, and all of them were liked. None has been tried, so the predictions are guesses.

| Idea | What it is | Which question it asks | What is missing |
|---|---|---|---|
| Company | There are no attacks. After everybody has moved, each unit counts the voices around it: one for each adjacent unit, plus its own. If more than half belong to one rival, it joins that rival. The neutral units have no voice. | It removes a rule, and it applies "more than half" to the space instead of the orders. Nobody can capture alone, and whoever flees is still touched by its hunter: do cooperation and the end of the games come for free? The risk is that everybody huddles together. | Nothing, although the plans of the laboratory are made for the attacks. For a training, the module needs its own reward |
| Footprints | Each cell shows in which direction the last unit left it. | The models have no memory: can the map be their memory? First they could follow the trails, then leave false ones. | Properties of the cells |
| Stillness hides | Whoever holds is visible from the next cell only. Whoever moves is visible as today. | Do ambushes and scouts emerge, if waiting is worth something? The risk is that nobody moves. | A sight that depends on who is watched |
| A glance is a word | In the module `facing`, a unit that holds can look anywhere. It has no effect, but everybody can see it. | Does it become a signal between friends, or a bluff? To find out, hide the glances from the players and see if they become weaker, as in [12. Learning to flank](../modules/facing/experiments/12-learning-to-flank/README.md). | New actions |
| The secret rule | Somebody opens a module in secret. A language model plays, knowing only what a normal player sees, and it must guess what has changed in as few rounds as possible. | The research question upside down: not which tactics come from a rule, but which rule explains what happens. It could become a small benchmark for the language models. | The module must not be named in the messages of that game. No training is needed |

### Ideas for the laboratory

| Item | Priority | Notes |
|---|---|---|
| Maps for the sight | Medium | An ambush behind the holes, and a scout that comes back. Today no map tells if hiding or scouting pays. |
| Tactics in the older recordings | Low | The four games of the module `standard` do not say what the captured units wanted to do. Replace them when a better model is ready. |
| More questions in the exam | Low | `python -m minrts.exam` does not say yet how often a friend steps into the way out of a prey, nor which tactics occur in the games of the model against itself. |
| What a reward really pays for | Medium | Given a module and some recorded games, show how often each reward is paid, to whom and in which situations. The mistake in the older reward would have been found at once, without any training. |
| A short training as a first filter | Low | Two minutes of training, before deciding if a rule deserves a long one. First find out if such a short one can predict the result of the long one: the metrics of the models trained so far can tell. |
| A command that creates a module | Low | It would write the folder, the smallest `module.js` and its line in `modules.js`. |
| Laboratory in a page | Low | The same report in a tab of the browser, for whoever does not have Node.js. |
| Exchange of rules | Low | The rules are programs, so nobody should run those of a stranger. If people start to share them, they must run in a closed environment, without access to the computer. |

---

## Stale games

The standard rules do not forbid stale scenarios, in which the players keep repeating the same actions and the game never ends. Any cure must be as principled as the decision engine and the visibility.

**Measured** with 87 simulated games with the default settings, where a scripted player replaced the human: 39% were not over after 1000 rounds. In about 10% of the games only one player was left, but some neutral units were not captured yet. In about 30% the rivals never finished each other: all on hold, endless chases at the same speed, or units attacking each other and denied forever. The trained models have the same problem: against themselves, 70% of the games were not over after 600 rounds, because the last units always run away.

**What has been tried.** A rule must be judged after a training, because the players learn how to survive:

| Rule | Do the games end before a training? | And after it? |
|---|---|---|
| One step of sight | Yes | **No**: see [6. One-step sight](../modules/standard/experiments/6-one-step-sight/README.md) |
| Each unit looks in one direction: module `facing` | Yes | **Few of them**: see [12. Learning to flank](../modules/facing/experiments/12-learning-to-flank/README.md) |
| Each unit sees only ahead: module `blinkers` | Not always | **Yes, most of them or all**: see [17. Learning to look](../modules/blinkers/experiments/17-learning-to-look/README.md) |
| Each step has a price: module `energy` | Yes, if the players save their energy | **Most of them**, but sometimes nobody looks for the last unit. **None**, if every order has a price in the reward: see [20. Spending with care](../modules/energy/experiments/20-spending-with-care/README.md) |
| The same, and nobody can have more energy than units: `energy` with `cap=true` | **Yes**, also with the players that had made peace: see [21. A cap on the energy](../modules/energy/experiments/21-a-cap-on-the-energy/README.md) | **Most of them**, but sometimes two camps stand in front of each other: see [22. Learning with the cap](../modules/energy/experiments/22-learning-with-the-cap/README.md) |
| Whoever is denied must rest | Yes | Not known yet: see [7. Ideas for new rules](../modules/standard/experiments/7-ideas-for-rules/README.md) |

**Another way is the cooperation**: three scripted units that close the ways out catch the same prey that escapes from thirty trained ones. If the models learn to do the same without becoming weaker (see "Next steps"), the games could end without any new rule.

**Rejected**, since they all depend on an arbitrary number of rounds:
- after 50 rounds without anybody beating its own record of units, the weakest player is out
- after 50 rounds without capturing anything, a player loses one unit
- same as the first one, but the player with most units wins.

---

## Training

The whole pipeline works, from the rules to the recorded games, and the first model beats both `Aggressive` and `Hunter` (see [1. Baseline](../modules/standard/experiments/1-baseline/README.md)). All the experiments are compared with it.

### No tactics yet

**(PO)** The baseline plays well locally, but its units do not coordinate: no pincer, no flanking, no temporary cooperation, no use of the chokepoints. It is most visible when they chase a single unit. Measured on the four games of the module `standard`, whenever a unit without friends within two steps had some rivals that close: it was captured once every 187 rounds, although in 58% of those rounds at least two units of the same rival were close to it.

What has been found out is in [EXPERIMENTS.md](EXPERIMENTS.md): the sight is not the obstacle, and the reward decides if the units cooperate. A rule can make a tactic emerge by itself, as the directions did with the flank. But all the three rewards that made them cooperate also made them weaker.

Still to be verified:
- **No memory**: a unit knows only what it sees within two steps, and the last round. Whoever goes around an enemy loses sight of it, and a chokepoint is noticed only from very close.
- **No possible alliance**: a unit cannot tell one rival from another, nor from a neutral unit. People can, thanks to the colours.

There are two problems, and they are equally important **(PO)**: how a model learns the tactics, and how we recognise them in a game. For the second one there is now a recogniser (see "Recogniser" in ARCHITECTURE.md). It finds the good positions, but it does not know the names of the tactics. The laboratory knows the names of some of them, but only when they succeed.

### Next steps

In this order. Any training needs the approval of the product owner.

1. **A cap on the energy, and a price on every order.** Saved for later **(PO)**, and the training is still to be approved. With `cap=true` nobody can have more energy than units **(PO)**. The model that learnt with the reward `careful`, without the cap, made peace, but it is the best player when the cap is on. The model that learnt with the cap and the reward `energy` is weak (see [22. Learning with the cap](../modules/energy/experiments/22-learning-with-the-cap/README.md)). So the cap seems to need the other reward.
   - **The question**: does the peace come back, when the players learn that holding with a full stash is free and going is not?
   - **Before the training**: the reward `careful` is in the folder of experiment 20. With the cap it must pay nothing to whoever holds when the stash is full, as the reward `energy` does.
   - **The training**: one model, 250 epochs, `cap=true`.
   - **It works if** at least half of the games end, the model wins more than a third of them against two `Hunter`, and there are less than 2 friends next to each unit. The final `careful` already does all of this with the cap, without having learnt with it. If the new model does it too, the cap and this reward become the defaults of the module.
2. **Wait in hiding**, to be approved: the sight of `blinkers` and the energy, together in one module. Each of them has what the other one lacks. In `blinkers` the games end, but nobody ever waits, so the ambushes are a habit. In `energy` waiting has a value, but the units stay in camps and they can even make peace (see [20. Spending with care](../modules/energy/experiments/20-spending-with-care/README.md)).
   - **The question**: do some units wait for an enemy in hiding, and does a camp fall when nobody sees its back?
   - **Before the training**: a module can start from one base only, so first find out how to put two of them together without writing any rule twice. Then the laboratory.
   - **The training**: one model, 250 epochs, with the cap if the previous step works. The reward depends on the previous step: a price on every order leads to peace, unless the energy has a cap.
   - **It works if** at least half of the games end, and the units hold in at least a third of their orders. Look also at who captures: a unit that was holding in the round before is an ambush.
3. **Cooperate with the directions**, approved **(PO)** but for later. In the module `facing` the models have learnt to attack from behind by themselves (see [12. Learning to flank](../modules/facing/experiments/12-learning-to-flank/README.md)), but they still let the last units run away. The reward of experiment 9, which pays whoever was necessary, taught the units to close the ways out: the two together could end the games. The settings: `module=facing reward=necessary`, and 500 epochs instead of 250, because the models of experiment 12 were still improving.
4. **Reward the whole team.** On hold **(PO)**: the results so far are enough to confirm or reject the insights. Whoever helps a capture should earn as much as whoever attacks, and whoever does nothing useful should not.
   - **What is known**: paying all the units nearby, or only those that were necessary for the capture, gave cooperation but a weaker player (see [9. Necessary friends](../modules/standard/experiments/9-necessary-friends/README.md)). Those models expand too slowly at the start, and they do not notice because they play against themselves only (see [10. Shared capture](../modules/standard/experiments/10-shared-capture/README.md)).
   - **What to try**: the reward `necessary` with a `Hunter` among the players of the training. If it is not enough, the opinion of a network that sees the whole board during the training only: each unit is judged by how much the position of its team has improved.
5. **Pay for the ground.** Saved for later **(PO)**, and the training is still to be approved. The baseline is strong because of a mistake in its reward, which paid the units that go alone after an enemy (see [15. The mistake on purpose](../modules/standard/experiments/15-mistake-on-purpose/README.md)). A principle should take its place.
   - **The principle**: an attack that forces an enemy to leave has gained its ground. Whoever takes the cell that an enemy has just left earns something, and whoever has left it pays the same. The sum is always zero, so an endless chase creates nothing, and fleeing is not free anymore. It mentions no tactic.
   - **Before the training**: write it as a module in the folder of the experiment, and count on some games of the baseline how often it is paid, to whom, and in which rounds. The mistake was paid 573 times in 24 games, 0.5 each time: it is a yardstick for choosing the amount.
   - **The training**: 250 epochs with `majority=false`, so that it can be compared with experiments 13, 14 and 15.
   - **It works if** the model wins at least 75% of the games against two `Hunter`, and has at least 18 units after 20 rounds against two `Passive`. These are the same thresholds as in experiment 15. Look also at how many games end.
6. **Show the owners of the units to the models.** By default everybody can tell the rivals from each other, and from the neutral units, whether they are people or programs **(PO)**. An option hides the owners from everybody, people included: every unit of somebody else looks the same. The input of the models changes, so this step comes together with a new training, and the model of the players of type `Trained` must be replaced.
7. **Train on many maps** **(PO)**, with different lengths, degrees of freedom and holes (option `carvings`), instead of the default one only. Keep some layouts out of the training, to find out whether a model has learnt a tactic or a map. The same training is the occasion to try a memory for each unit.

**The exam** of a new model is always the same: `python -m minrts.exam` (see README.md). To take the place of the baseline, a model must win against the computer players at least as often, and catch more lone units. A scripted team catches almost all of them.

**The training must not use chosen positions** (option `positions`), because the tactics should emerge and not be taught.

Two trainings with the same rules can end differently: to claim that a rule lets a tactic emerge, train a few models for each version of the rules. How much they differ is in "How much to trust these results", in [EXPERIMENTS.md](EXPERIMENTS.md).

### Training experiments

Each experiment follows the same steps: define a hypothesis, train, log the metrics, record some games, review them in `replay.html`, and document the findings: see "How to add an experiment" in [EXPERIMENTS.md](EXPERIMENTS.md).

| Experiment | Question it answers |
|---|---|
| Names of the tactics **(PO)** | Can the recogniser tell a pincer from an ambush? It needs some examples of each one. The laboratory can stage them: it knows when a pincer, a pin or a defence occurs, and its games can be recorded. |
| Hidden owners **(PO)** | Can a model recognise its rivals by their behaviour, when the option that hides the owners is on (see "Next steps")? There are two questions. Which units belong together: it can be guessed even if all the players follow the same model, because friends defend each other. A first test needs no training of the players: show some rounds of a recording to a separate model, without the owners. Which rival is which: it needs rivals that behave differently. Both need a memory. |
| Different rules | Which strategies emerge if the rules change? For example, if a defence is weaker, do the agents still stay together? Train one model for each module, then let each of them play the module of the other. |
| Map scaling | Does a policy trained on length 5 transfer to length 7 or 9? |
| Three players | Does the agent learn coalitions or backstabbing? |
| Topology of the holes | With four degrees of freedom, does the agent use the terrain to defend and to ambush? |
| Observation ablation | How much does the visibility of the intents matter? |
| Reward shaping | The current reward (see the README of the module `standard`) was chosen after a few short trainings. Does it steer the strategy? Compare it with the final result only, or with a potential-based shaping. |
| Network capacity | Two hidden layers of 128 learn more than two of 64. Is 256 even better, in the same time? |
| Curriculum learning | Is it faster to train on length 3 and then fine-tune on length 5 and 9? |
| Population-based training | What does a league of agents learn, with different hyperparameters and rewards? |
| Attention-based architecture | Does a small transformer over the visible units learn to coordinate them? |

### Lessons learned

- **An agent needs behaviour validation, not just tests.** All the tests passed while the observations were not rotated to the frame of the player, and the agents could only march in a straight line. Watching one recorded game in `replay.html` was enough to notice. Record a game at the first epoch, and review it before committing to a long run.
- **The rotation of the player is everywhere.** It affects the order of the observed cells, the actions, and the directions of the intents. Any new feature with a direction must explicitly decide its frame: local by default, global for the recordings only.
- **Read only complete rounds.** The intents of the current round are still being collected while the units decide, so what a unit sees would depend on its turn.
- **The same thing written twice needs a test that compares the two.** The observations of the older training were slightly different from those of the game, and nobody noticed.
