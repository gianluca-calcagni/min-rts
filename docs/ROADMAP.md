# ROADMAP.md

This file contains only what is still to do. What the project does today is described in ARCHITECTURE.md and DESIGN.md, and the reasons behind it are in "Decisions log" in ARCHITECTURE.md.

## Status

The game, the servers, the replay viewer, the computer players, and the connection with the AI are complete. The next topic is the core purpose of the project: which rules let advanced tactics emerge by themselves, and how to recognise them. Whatever else is left has a low priority, or is on hold.

| Item | Status |
|---|---|
| Game improvements | Low priority, see "Future directions" |
| Rules of the game | Some ideas, on hold: see "Rules" |
| Rules against stale games | On hold, see "Stale games" |
| Training of the AI | The baseline is ready, but it has no tactics. The next steps are agreed: see "Training" |

---

## Future directions

| Item | Priority | Notes |
|---|---|---|
| Names of the other players | Low | Show each player the names of its rivals, and tell when one of them resigns or is replaced by a computer player. Today only the host knows. |
| More visual cues | Low | (a) When an enemy steps into the fog and there is only one cell where it can be, show its ghost there for one round. (b) When the player is defeated, the board loses its colours. |
| Tougher bot | Low | A new type of bot that coordinates its units: same pathfinding as the human player, attacks in pairs, defence of the threatened units. The existing bots stay as they are, so the difficulty is chosen through the option `players` of the server. |
| Breathing light | Very low | Make the board feel alive with a very slow and faint change in the glow of the pieces. It must be the same for all the factions, and it must never affect the size of the pieces. First, find out if the board feels too still without it. |
| Click and drag to set a direction | Very low | An alternative to the right-click on a target cell. It would complement the box that selects the units. |
| Optimised breadth-first search | Very low | It would find a way around the holes, by remembering the distances from each target. It is faster than the current pathfinding with many units, but slower with few: see the decisions log in ARCHITECTURE.md. A cheaper alternative is a unit that never steps straight back to the cell it comes from: with many holes, the long journeys that never arrive drop from about 8% to about 2%. |

---

## Rules

The laboratory (`lab.js`, see RULES_GUIDE.md) tells in less than a minute what a rule causes, so many of them can be tried before choosing which ones deserve a training.

### Which sight

How far a unit sees is now a rule like the others (see RULES_GUIDE.md). A first test, without any training, is in [experiments/5-short-sight](../experiments/5-short-sight/README.md), and three models trained with one step are in [experiments/6-one-step-sight](../experiments/6-one-step-sight/README.md). The standard sight is still two steps. What is left:
- **No sight at all** needs a memory in the models, otherwise a unit forgets at once what it has discovered. The reward for a capture must change too, because `get_rewards` in `rollout.py` notices only the enemies that the attacker had seen.
- **Three steps or more** need a bigger input: today the models ignore what is farther than two steps.

### Ideas for new rules

**On hold (PO)**. They are in order of interest, and they should be added one at a time, otherwise nobody can tell which one caused a tactic. New features should belong to the map, not to special units **(PO)**.

| Idea | What it is | What is known |
|---|---|---|
| Facing **(PO)** | Each unit always looks in one of the six directions. In each round it turns by one sextant at most, and then it can step ahead. | The best candidate for flanking. The rule is ready (see [experiments/7-ideas-for-rules](../experiments/7-ideas-for-rules/README.md)) and the commands do not change. The rest does: the messages, the input of the models, and the look of the pieces. To decide: which way a unit turns when it must go straight back. If it is always clockwise, left and right are not equal. |
| A cost for the denied intents **(PO)** | Whoever is denied must rest for one round. An alternative is a budget: each action has a price, and holding gives some of it back. | The most promising one: a defence is also an occasion to counterattack. The rule is ready, in the same folder. To decide: should a defence that nobody needed cost as much as a failed attack? |
| Rest after a capture | Whoever has just captured must rest for one round. | Little effect on the current players in the laboratory. |
| Lighthouse **(PO)** | Whoever is in a certain cell sees farther. | A `Sight` can already depend on the cell of the unit. The map must show where the lighthouses are. |
| Places where new units appear **(PO)** | Something worth holding, so that it pays to expand and to raid. | The number of units is constant today, and the speed of the game depends on it. |
| Enclosure | As in Go, a group without any free cell around it is captured. | Probably not needed. Today an enclosed group can defend itself forever, if it is well organised: see the same folder. |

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

**Two candidates**, among the "Ideas for new rules": the facing, and a cost for the denied intents. With either of them the games between trained players end (see [experiments/7-ideas-for-rules](../experiments/7-ideas-for-rules/README.md)), but those players have never learnt the new rules. A sight of one step looked like a cure too, until the players learnt it: see [experiments/6-one-step-sight](../experiments/6-one-step-sight/README.md).

**Another way is the cooperation**: three scripted units that close the ways out catch the same prey that escapes from thirty trained ones. If the first of the "Next steps" of the training works, the games could end without any new rule.

**Rejected**, since they all depend on an arbitrary number of rounds:
- after 50 rounds without anybody beating its own record of units, the weakest player is out
- after 50 rounds without capturing anything, a player loses one unit
- same as the first one, but the player with most units wins.

---

## Training

The whole pipeline works, from the rules to the recorded games, and the first model beats both `Aggressive` and `Hunter` (see [experiments/1-baseline](../experiments/1-baseline/README.md)). All the experiments are compared with it.

### No tactics yet

**(PO)** The baseline plays well locally, but its units do not coordinate: no pincer, no flanking, no temporary cooperation, no use of the chokepoints. It is most visible when they chase a single unit. Measured on the four games of `assets/replays/`, whenever a unit without friends within two steps had some rivals that close: it was captured once every 187 rounds, although in 58% of those rounds at least two units of the same rival were close to it.

What has been found out is in [experiments/](../experiments/README.md): the rules and the sight are not the obstacle, and the reward decides if the units cooperate. But the first reward that made them cooperate also made them weaker.

Still to be verified:
- **No memory**: a unit knows only what it sees within two steps, and the last round. Whoever goes around an enemy loses sight of it, and a chokepoint is noticed only from very close.
- **No possible alliance**: a unit cannot tell one rival from another, nor from a neutral unit. People can, thanks to the colours.

There are two problems, and they are equally important **(PO)**: how a model learns the tactics, and how we recognise them in a game. For the second one there is now a recogniser (see "Recogniser" in ARCHITECTURE.md). It finds the good positions, but it does not know the names of the tactics. The laboratory knows the names of some of them, but only when they succeed.

### Next steps

In this order. Any training needs the approval of the product owner.

1. **Reward the whole team.** Whoever helps a capture should earn as much as whoever attacks, and whoever does nothing useful should not. The first way, the same reward for all the units nearby, gave cooperation but a weaker player. The next one to try is the opinion of a network that sees the whole board during the training only: each unit is judged by how much the position of its team has improved. The exam has two parts, and a new model must pass both: the victories against the computer players, not fewer than the baseline, and the hunt of a lone unit: the current model catches it 0 times out of 60, the scripted team 60 out of 60. The training must not use chosen positions (option `positions`), because the tactics should emerge and not be taught.
2. **Show the owners of the units to the models.** By default everybody can tell the rivals from each other, and from the neutral units, whether they are people or programs **(PO)**. An option hides the owners from everybody, people included: every unit of somebody else looks the same. The input of the models changes, so this step comes together with a new training, and the model of the players of type `Trained` must be replaced.
3. **Train on many maps** **(PO)**, with different lengths, degrees of freedom and holes (option `carvings`), instead of the default one only. Keep some layouts out of the training, to find out whether a model has learnt a tactic or a map. The same training is the occasion to try a memory for each unit.

Two trainings with the same rules can end differently: to claim that a rule lets a tactic emerge, train a few models for each version of the rules.

### Training experiments

Each experiment follows the same steps: define a hypothesis, train, log the metrics, record some games, review them in `replay.html`, and document the findings in a new subfolder of `experiments/`.

| Experiment | Question it answers |
|---|---|
| Names of the tactics **(PO)** | Can the recogniser tell a pincer from an ambush? It needs some examples of each one. The laboratory can stage them: it knows when a pincer, a pin or a defence occurs, and its games can be recorded. |
| Hidden owners **(PO)** | Can a model recognise its rivals by their behaviour, when the option of step 2 hides the owners? There are two questions. Which units belong together: it can be guessed even if all the players follow the same model, because friends defend each other. A first test needs no training of the players: show some rounds of a recording to a separate model, without the owners. Which rival is which: it needs rivals that behave differently. Both need a memory. |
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
