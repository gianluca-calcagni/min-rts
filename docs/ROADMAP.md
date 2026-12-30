# ROADMAP.md

This file contains only what is still to do. What the project does today is described in ARCHITECTURE.md and DESIGN.md, and the reasons behind it are in "Decisions log" in ARCHITECTURE.md.

## Status

The game, the servers, the replay viewer, the computer players, and the connection with the AI are complete. The topic of the moment is the core purpose of the project: which rules let advanced tactics emerge by themselves, and how to recognise them. Whatever else is left has a low priority, or is on hold.

| Item | Status |
|---|---|
| Game improvements | Low priority, see "Future directions" |
| Rules of the game | The majority and the direction of the units are ready, as options. The other ideas are on hold: see "Rules" |
| Rules against stale games | On hold, see "Stale games" |
| Training of the AI | The baseline plays well, but its units do not cooperate. The models that cooperate play worse. The next steps are agreed: see "Training" |

---

## Future directions

| Item | Priority | Notes |
|---|---|---|
| One board for the game and for the replays **(PO)** | Medium | `index.html` and `replay.html` already share the stylesheet, the board and the classes of the pieces (`hexBoard.js`), but each one has its own code to decide what a piece shows, so any new cue must be added twice. See "One board for two pages". |
| New rules in isolation **(PO)** | Medium | Try a brand new rule without touching the engine, give it a version, and adopt it only if it is worth it. See "Rules as packages". |
| Names of the other players | Low | Show each player the names of its rivals, and tell when one of them resigns or is replaced by a computer player. Today only the host knows. |
| More visual cues | Low | (a) When an enemy steps into the fog and there is only one cell where it can be, show its ghost there for one round. (b) When the player is defeated, the board loses its colours. |
| Tougher bot | Low | A new type of bot that coordinates its units: same pathfinding as the human player, attacks in pairs, defence of the threatened units. The existing bots stay as they are, so the difficulty is chosen through the option `players` of the server. |
| Units in three dimensions **(PO)** | Very low | With the option `front` the direction of a unit matters, but a flat board does not make it intuitive for people. An isometric view, or a parallax, could show units that really rotate. |
| Breathing light | Very low | Make the board feel alive with a very slow and faint change in the glow of the pieces. It must be the same for all the factions, and it must never affect the size of the pieces. First, find out if the board feels too still without it. |
| Click and drag to set a direction | Very low | An alternative to the right-click on a target cell. It would complement the box that selects the units. |
| Optimised breadth-first search | Very low | It would find a way around the holes, by remembering the distances from each target. It is faster than the current pathfinding with many units, but slower with few: see the decisions log in ARCHITECTURE.md. A cheaper alternative is a unit that never steps straight back to the cell it comes from: with many holes, the long journeys that never arrive drop from about 8% to about 2%. |

### One board for two pages

**(PO)** The game and the replay viewer must show the same things, and they must be updated together. Some pointers:
- **One description of the board**: a plain object with the pieces, the ghosts, the cells in sight and the events of a round. The game builds it from the messages, the replay viewer from the recording. This is the only part that differs.
- **One class that draws it**, in `hexBoard.js`: today `renderPosition()` and `renderPiece()` in `replayController.js` repeat a part of what `clientSideController.js` does. What only the game has, such as the selection and the standing orders, is added on top.
- **One test that compares the two**: play a game, record it, and check that both pages give the same classes to each piece at each round, from the point of view of the same player. It can be written before the change, to protect it.

### Rules as packages

**(PO)** Today a file like `rules.js` can replace the rules, and `lab.js` tells what it causes. It is enough if the rule only decides which intents are granted. The direction of the units needed more: a property of the units, an option of the host, a field in the messages and in the recordings, a cue on the board, and new numbers in the input of the models. So it is spread over many files, and it cannot be removed easily. Some pointers:
- **A package declares what it needs**: its name, its version, its options with their default values, and the properties that it adds to the units, each one with its possible values, who can see it, and whether it depends on the point of view of the player (a direction must be rotated). The server, the recordings, the viewer and the input of the models handle any declared property in the same way, without knowing its meaning.
- **One folder for each version**, such as `rules/facing/1/`, which never changes once an experiment has used it. The recordings and the trainings already write down the fingerprint of the rules: the name and the version would make it readable, and an old experiment could be repeated without any patch.
- **The way in**: `Rule.check()`, then the laboratory, then a training, and finally the decision of the product owner. A package that is adopted moves to the standard rules, with its options off by default.
- **A good first exercise** is to rewrite the direction as a package: if the results of [experiments/12-learning-to-flank](../experiments/12-learning-to-flank/README.md) do not change, the design works.

---

## Rules

The laboratory (`lab.js`, see RULES_GUIDE.md) tells in less than a minute what a rule causes, so many of them can be tried before choosing which ones deserve a training.

### Which sight

How far a unit sees is now a rule like the others (see RULES_GUIDE.md). A first test, without any training, is in [experiments/5-short-sight](../experiments/5-short-sight/README.md), and three models trained with one step are in [experiments/6-one-step-sight](../experiments/6-one-step-sight/README.md). The standard sight is still two steps. What is left:
- **No sight at all** needs a memory in the models, otherwise a unit forgets at once what it has discovered. The reward for a capture must change too, because `get_rewards` in `rollout.py` notices only the enemies that the attacker had seen.
- **Three steps or more** need a bigger input: today the models ignore what is farther than two steps.

### Ideas for new rules

**On hold (PO).** They are in order of interest, and they should be added one at a time, otherwise nobody can tell which one caused a tactic. New features should belong to the map, not to special units **(PO)**.

| Idea | What it is | What is known |
|---|---|---|
| Leaving is not always faster | Today a unit that steps away escapes from any number of attackers. Its step could count as one voice in the contest for its cell, so that one attacker stops it and two capture it. | The best candidate for cooperation: half of the attacks fail because the target steps away (see [experiments/8-majority](../experiments/8-majority/README.md)). To solve first: some contests could wait for each other, and the outcome must stay unique. |
| Looking ahead only | With the option `front`, a unit could also see only what is in front of it. | The natural second step after the direction, for scouts and ambushes. A `Sight` receives the unit, so it knows `unit.direction`, but today it can only choose a number of steps. |
| A cost for the denied intents **(PO)** | Whoever is denied must rest for one round. An alternative is a budget: each action has a price, and holding gives some of it back. | A defence is also an occasion to counterattack. The rule is ready, in [experiments/7-ideas-for-rules](../experiments/7-ideas-for-rules/README.md). A defence that nobody needed is free, because by the principle it does not fail. |
| Rest after a capture | Whoever has just captured must rest for one round. | Little effect on the current players in the laboratory. |
| Lighthouse **(PO)** | Whoever is in a certain cell sees farther. | A `Sight` can already depend on the cell of the unit. The map must show where the lighthouses are. |
| Places where new units appear **(PO)** | Something worth holding, so that it pays to expand and to raid. | The number of units is constant today, and the speed of the game depends on it. |
| Enclosure | As in Go, a group without any free cell around it is captured. | Probably not needed. With the unanimity an enclosed group can defend itself forever, if it is well organised. With the majority it falls, if the attackers are more. See [experiments/7-ideas-for-rules](../experiments/7-ideas-for-rules/README.md). |

### Ideas for the laboratory

| Item | Priority | Notes |
|---|---|---|
| Maps for the sight | Medium | An ambush behind the holes, and a scout that comes back. Today no map tells if hiding or scouting pays. |
| Tactics in the older recordings | Low | The four games of `assets/replays/` do not say what the captured units wanted to do. Replace them when a better model is ready. |
| Scripts of the hunts | Low | Publish the scripts that measured the coordination in `experiments/`, so that anybody can repeat them. |
| Laboratory in a page | Low | The same report in a tab of the browser, for whoever does not have Node.js. |
| Exchange of rules | Low | The rules are programs, so nobody should run those of a stranger. If people start to share them, they must run in a closed environment, without access to the computer. |

---

## Stale games

**On hold.** The rules do not forbid stale scenarios, in which the players keep repeating the same actions and the game never ends. It would be interesting to steer the rules so that staleness leads to certain loss, but the new rule must be as principled as the decision engine and the visibility.

**Measured** with 87 simulated games with the default settings, where a scripted player replaced the human: 39% were not over after 1000 rounds. In about 10% of the games only one player was left, but some neutral units were not captured yet. In about 30% the rivals never finished each other: all on hold, endless chases at the same speed, or units attacking each other and denied forever. The trained models have the same problem: against themselves, 70% of the games were not over after 600 rounds, because the last units always run away.

**Two candidates**, among the "Ideas for new rules": the direction of the units (options `front` and `turn`), and a cost for the denied intents. With either of them the games between trained players end (see [experiments/7-ideas-for-rules](../experiments/7-ideas-for-rules/README.md)), as long as those players have never learnt the new rules. After a training with the directions, only a quarter of the games end with `front=1`, and fewer with `front=3` (see [experiments/12-learning-to-flank](../experiments/12-learning-to-flank/README.md)). The same happened with a sight of one step: see [experiments/6-one-step-sight](../experiments/6-one-step-sight/README.md). Nobody has learnt the cost for the denied intents yet.

**Another way is the cooperation**: three scripted units that close the ways out catch the same prey that escapes from thirty trained ones. If the models learn to do the same without becoming weaker (see "Next steps"), the games could end without any new rule.

**Rejected**, since they all depend on an arbitrary number of rounds:
- after 50 rounds without anybody beating its own record of units, the weakest player is out
- after 50 rounds without capturing anything, a player loses one unit
- same as the first one, but the player with most units wins.

---

## Training

The whole pipeline works, from the rules to the recorded games, and the first model beats both `Aggressive` and `Hunter` (see [experiments/1-baseline](../experiments/1-baseline/README.md)). All the experiments are compared with it.

### No tactics yet

**(PO)** The baseline plays well locally, but its units do not coordinate: no pincer, no flanking, no temporary cooperation, no use of the chokepoints. It is most visible when they chase a single unit. Measured on the four games of `assets/replays/`, whenever a unit without friends within two steps had some rivals that close: it was captured once every 187 rounds, although in 58% of those rounds at least two units of the same rival were close to it.

What has been found out is in [experiments/](../experiments/README.md): the sight is not the obstacle, and the reward decides if the units cooperate. A rule can make a tactic emerge by itself, as the directions did with the flank. But all the three rewards that made them cooperate also made them weaker.

Still to be verified:
- **No memory**: a unit knows only what it sees within two steps, and the last round. Whoever goes around an enemy loses sight of it, and a chokepoint is noticed only from very close.
- **No possible alliance**: a unit cannot tell one rival from another, nor from a neutral unit. People can, thanks to the colours.

There are two problems, and they are equally important **(PO)**: how a model learns the tactics, and how we recognise them in a game. For the second one there is now a recogniser (see "Recogniser" in ARCHITECTURE.md). It finds the good positions, but it does not know the names of the tactics. The laboratory knows the names of some of them, but only when they succeed.

### Next steps

In this order. Any training needs the approval of the product owner.

1. **Cooperate with the directions**, approved **(PO)** but for later. With `front=1` the models have learnt to attack from behind by themselves (see [experiments/12-learning-to-flank](../experiments/12-learning-to-flank/README.md)), but they still let the last units run away. The reward of experiment 9, which pays whoever was necessary, taught the units to close the ways out: the two together could end the games. The settings: `front=1`, the patch of experiment 9, 500 epochs instead of 250, because the models of experiment 12 were still improving.
2. **Reward the whole team.** On hold **(PO)**: the results so far are enough to confirm or reject the insights. Whoever helps a capture should earn as much as whoever attacks, and whoever does nothing useful should not.
   - **What is known**: paying all the units nearby, or only those that were necessary for the capture, gave cooperation but a weaker player (see [experiments/9-necessary-friends](../experiments/9-necessary-friends/README.md)). Those models expand too slowly at the start, and they do not notice because they play against themselves only (see [experiments/10-shared-capture](../experiments/10-shared-capture/README.md)).
   - **What to try**: the reward of experiment 9 with a `Hunter` among the players of the training. If it is not enough, the opinion of a network that sees the whole board during the training only: each unit is judged by how much the position of its team has improved.
3. **Show the owners of the units to the models.** By default everybody can tell the rivals from each other, and from the neutral units, whether they are people or programs **(PO)**. An option hides the owners from everybody, people included: every unit of somebody else looks the same. The input of the models changes, so this step comes together with a new training, and the model of the players of type `Trained` must be replaced.
4. **Train on many maps** **(PO)**, with different lengths, degrees of freedom and holes (option `carvings`), instead of the default one only. Keep some layouts out of the training, to find out whether a model has learnt a tactic or a map. The same training is the occasion to try a memory for each unit.

**The exam** of a new model has two parts, and it must pass both: the victories against the computer players, not fewer than the baseline, and the hunt of a lone unit, which the baseline catches 0 times out of 60 and the scripted team 60 out of 60.

**The training must not use chosen positions** (option `positions`), because the tactics should emerge and not be taught.

Two trainings with the same rules can end differently: to claim that a rule lets a tactic emerge, train a few models for each version of the rules.

### Training experiments

Each experiment follows the same steps: define a hypothesis, train, log the metrics, record some games, review them in `replay.html`, and document the findings in a new subfolder of `experiments/`.

| Experiment | Question it answers |
|---|---|
| Names of the tactics **(PO)** | Can the recogniser tell a pincer from an ambush? It needs some examples of each one. The laboratory can stage them: it knows when a pincer, a pin or a defence occurs, and its games can be recorded. |
| Hidden owners **(PO)** | Can a model recognise its rivals by their behaviour, when the option that hides the owners is on (see "Next steps")? There are two questions. Which units belong together: it can be guessed even if all the players follow the same model, because friends defend each other. A first test needs no training of the players: show some rounds of a recording to a separate model, without the owners. Which rival is which: it needs rivals that behave differently. Both need a memory. |
| Different rules | Which strategies emerge if the rules change? For example, if a defence is weaker, do the agents still stay together? Train one model for each `rules.js`, then let each of them play with the rules of the other. |
| Map scaling | Does a policy trained on length 5 transfer to length 7 or 9? |
| Three players | Does the agent learn coalitions or backstabbing? |
| Topology of the holes | With four degrees of freedom, does the agent use the terrain to defend and to ambush? |
| Observation ablation | How much does the visibility of the intents matter? |
| Reward shaping | The current reward (see experiments/1-baseline) was chosen after a few short trainings. Does it steer the strategy? Compare it with the final result only, or with a potential-based shaping. |
| Network capacity | Two hidden layers of 128 learn more than two of 64. Is 256 even better, in the same time? |
| Curriculum learning | Is it faster to train on length 3 and then fine-tune on length 5 and 9? |
| Population-based training | What does a league of agents learn, with different hyperparameters and rewards? |
| Attention-based architecture | Does a small transformer over the visible units learn to coordinate them? |

### Lessons learned

- **An agent needs behaviour validation, not just tests.** All the tests passed while the observations were not rotated to the frame of the player, and the agents could only march in a straight line. Watching one recorded game in `replay.html` was enough to notice. Record a game at the first epoch, and review it before committing to a long run.
- **The rotation of the player is everywhere.** It affects the order of the observed cells, the actions, and the directions of the intents. Any new feature with a direction must explicitly decide its frame: local by default, global for the recordings only.
- **Read only complete rounds.** The intents of the current round are still being collected while the units decide, so what a unit sees would depend on its turn.
- **The same thing written twice needs a test that compares the two.** The observations of the older training were slightly different from those of the game, and nobody noticed.
