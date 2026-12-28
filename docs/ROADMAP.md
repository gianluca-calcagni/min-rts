# ROADMAP.md

This file contains only what is still to do. What the project does today is described in ARCHITECTURE.md and DESIGN.md, and the reasons behind it are in "Decisions log" in ARCHITECTURE.md.

## Status

The game, the servers, the replay viewer, the computer players, and the connection with the AI are complete. There is no work in progress: whatever is left has a low priority, or is on hold.

| Item | Status |
|---|---|
| Game improvements | Low priority, see "Future directions" |
| Rules against stale games | On hold, see "Stale games" |
| Training of the AI | On hold, see "Training" |

---

## Future directions

| Item | Priority | Notes |
|---|---|---|
| Names of the other players | Low | Show each player the names of its rivals, and tell when one of them resigns or is replaced by a computer player. Today only the host knows. |
| More visual cues | Low | (a) When an enemy steps into the fog and there is only one cell where it can be, show its ghost there for one round. (b) When the player is defeated, the board loses its colours. |
| Composable rules | Low | Use the class `Rule` to experiment with different strategies for resolving the conflicts. |
| Tougher bot | Low | A new type of bot that coordinates its units: same pathfinding as the human player, attacks in pairs, defence of the threatened units. The existing bots stay as they are, so the difficulty is chosen through the option `players` of the server. |
| Breathing light | Very low | Make the board feel alive with a very slow and faint change in the glow of the pieces. It must be the same for all the factions, and it must never affect the size of the pieces. First, find out if the board feels too still without it. |
| Click and drag to set a direction | Very low | An alternative to the right-click on a target cell. It would complement the box that selects the units. |
| Optimised breadth-first search | Very low | It would find a way around the holes, by remembering the distances from each target. It is faster than the current pathfinding with many units, but slower with few: see the decisions log in ARCHITECTURE.md. A cheaper alternative is a unit that never steps straight back to the cell it comes from: with many holes, the long journeys that never arrive drop from about 8% to about 2%. |

---

## Stale games

**On hold.** The rules do not forbid stale scenarios, in which the players keep repeating the same actions and the game never ends. It would be interesting to steer the rules so that staleness leads to certain loss, but the new rule must be as principled as the decision engine and the visibility.

**Measured** with 87 simulated games with the default settings, where a scripted player replaced the human: 39% were not over after 1000 rounds. In about 10% of the games only one player was left, but some neutral units were not captured yet. In about 30% the rivals never finished each other: all on hold, endless chases at the same speed, or units attacking each other and denied forever.

**Rejected**, since they all depend on an arbitrary number of rounds:
- after 50 rounds without anybody beating its own record of units, the weakest player is out
- after 50 rounds without capturing anything, a player loses one unit
- same as the first one, but the player with most units wins.

---

## Training

**On hold.** The whole pipeline works, from the training to a model that plays in the browser, but the current model is weak: it loses against `Hunter` and `Aggressive`. A better one only needs to be exported with `python -m minrts.export_model`.

### Defects to fix before any new training

- `train_ppo.py` and `train_ppo_js.py`: `TrajectoryBuffer.compute_gae` treats the moves made by different units in the same round as consecutive time steps, so rewards leak between units and discounting gets stronger as an army grows. The results obtained so far are not a reliable baseline.
- `ppo_update`: there are only 4 full-batch updates per epoch, and the policy barely changes (clip fraction is close to 0 throughout the last 1000-epoch run). Try mini-batches first.
- `train_ppo_js.py`: the observation reads the intents of two rounds ago instead of the last round, unlike `observation.py`. Moreover, it does not wrap the coordinates at the edges of the map, so the cells across the edge look like fog. The players connected with `play.py` have the same problem, while those of type `Trained` do not: `Bot.getObservation()` can be used as a reference.

### Python side

To be decided: whether to keep the Python engine or to deprecate it. The main argument for keeping it is the fast iteration on experiments; the main argument against it is that there are two engines to maintain and compare. The rest depends on that: tests that compare the observations of the two engines, configuration file for the training.

### Training experiments

Each experiment follows the same steps: define a hypothesis, train, log the metrics, record some games, review them in `replay.html`, and document the findings.

| Experiment | Question it answers |
|---|---|
| Map scaling | Does a policy trained on length 5 transfer to length 7 or 9? |
| Three players | Does the agent learn coalitions or backstabbing? |
| Topology of the holes | With four degrees of freedom, does the agent use the terrain to defend and to ambush? |
| Observation ablation | How much does the visibility of the intents matter? |
| Reward shaping | The current shaping is crude, and it is different in the two training programs (see "Reward" in ARCHITECTURE.md). How does it compare with a reward for each capture, with the terminal bonus only, or with a potential-based shaping? |
| Network capacity | Are two hidden layers of 64 enough? Test 128-128 and 32-32. |
| Curriculum learning | Is it faster to train on length 3 and then fine-tune on length 5 and 9? |
| Population-based training | What does a league of agents learn, with different hyperparameters and rewards? |
| Attention-based architecture | Does a small transformer over the visible units learn to coordinate them? |
| Comparison of the two engines | With the same hyperparameters, are the learning curves within noise? If not, one engine has a bug. |

### Lessons learned

- **Faithful ports need behaviour validation, not just tests.** All the tests passed while the observations were not rotated to the frame of the player, and the agents could only march in a straight line. Watching one recorded game in `replay.html` was enough to notice. Record a game at the first epoch, and review it before committing to a long run.
- **The rotation of the player is everywhere.** It affects the order of the observed cells, the actions, and the directions of the intents. Any new feature with a direction must explicitly decide its frame: local by default, global for the recordings only.
- **Read only complete rounds.** The intents of the current round are still being collected while the units decide, so what a unit sees would depend on its turn.
- **Two engines help debugging if they stay in sync, and they are a liability if they drift.** The JS engine is the canonical one.
