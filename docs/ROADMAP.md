# ROADMAP.md

This file contains only what is still to do. What the project does today is described in ARCHITECTURE.md and DESIGN.md, and the reasons behind it are in "Decisions log" in ARCHITECTURE.md.

## Status

The game, the servers, the replay viewer, the computer players, and the connection with the AI are complete. There is no work in progress: whatever is left has a low priority, or is on hold.

| Item | Status |
|---|---|
| Game improvements | Low priority, see "Future directions" |
| Rules against stale games | On hold, see "Stale games" |
| Training of the AI | The baseline is ready, but it has no tactics: see "Training" |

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

## Stale games

**On hold.** The rules do not forbid stale scenarios, in which the players keep repeating the same actions and the game never ends. It would be interesting to steer the rules so that staleness leads to certain loss, but the new rule must be as principled as the decision engine and the visibility.

**Measured** with 87 simulated games with the default settings, where a scripted player replaced the human: 39% were not over after 1000 rounds. In about 10% of the games only one player was left, but some neutral units were not captured yet. In about 30% the rivals never finished each other: all on hold, endless chases at the same speed, or units attacking each other and denied forever. The trained models have the same problem: against themselves, 70% of the games were not over after 600 rounds, because the last units always run away.

**Rejected**, since they all depend on an arbitrary number of rounds:
- after 50 rounds without anybody beating its own record of units, the weakest player is out
- after 50 rounds without capturing anything, a player loses one unit
- same as the first one, but the player with most units wins.

---

## Training

The whole pipeline works, from the rules to the recorded games, and the first model beats both `Aggressive` and `Hunter` (see "Baseline" in ARCHITECTURE.md). All the experiments are compared with it.

### No tactics yet

**(PO)** The baseline plays well locally, but its units do not coordinate: no pincer, no flanking, no temporary cooperation, no use of the chokepoints. It is most visible when they chase a single unit. Measured on the four games of `assets/replays/`, whenever a unit without friends within two steps had some rivals that close: it was captured once every 187 rounds, although in 58% of those rounds at least two units of the same rival were close to it.

Some likely causes, still to be verified:
- **The reward**: whoever captures earns about 0.58, whoever only closes the way out earns about 0.08.
- **No common plan**: each unit decides alone, and it does not know what its friends are about to do.
- **No possible alliance**: a unit cannot tell one rival from another, nor from a neutral unit.

There are two problems, and they are equally important **(PO)**: how a model learns the tactics, and how we recognise them in a game. The second one may help the first, because whatever judges the whole board could also teach which units deserve the credit.

### Training experiments

Each experiment follows the same steps: define a hypothesis, train, log the metrics, record some games, review them in `replay.html`, and document the findings.

| Experiment | Question it answers |
|---|---|
| Recognition of the tactics **(PO)** | Can a model that sees the whole board guess the winner, the final score, and who will own each unit some rounds later? If the chances of a player improve while the number of its units stays the same, it is likely to be a tactic. The "surprise" of a round, area by area, could tell which moments are worth watching. |
| Credit for the team | Do the units learn to close the ways out, if a model that sees the whole board judges them during the training only? The players would still know only what the rules allow. |
| Different rules | Which strategies emerge if the rules change? For example, if a defence is weaker, do the agents still stay together? Train one model for each `rules.js`, then let each of them play with the rules of the other. |
| Map scaling | Does a policy trained on length 5 transfer to length 7 or 9? |
| Three players | Does the agent learn coalitions or backstabbing? |
| Topology of the holes | With four degrees of freedom, does the agent use the terrain to defend and to ambush? |
| Observation ablation | How much does the visibility of the intents matter? |
| Reward shaping | The current reward (see "Reward" in ARCHITECTURE.md) was chosen after a few short trainings. Does it steer the strategy? Compare it with the final result only, or with a potential-based shaping. |
| Network capacity | Two hidden layers of 128 learn more than two of 64. Is 256 even better, in the same time? |
| Curriculum learning | Is it faster to train on length 3 and then fine-tune on length 5 and 9? |
| Population-based training | What does a league of agents learn, with different hyperparameters and rewards? |
| Attention-based architecture | Does a small transformer over the visible units learn to coordinate them? |

### Lessons learned

- **An agent needs behaviour validation, not just tests.** All the tests passed while the observations were not rotated to the frame of the player, and the agents could only march in a straight line. Watching one recorded game in `replay.html` was enough to notice. Record a game at the first epoch, and review it before committing to a long run.
- **The rotation of the player is everywhere.** It affects the order of the observed cells, the actions, and the directions of the intents. Any new feature with a direction must explicitly decide its frame: local by default, global for the recordings only.
- **Read only complete rounds.** The intents of the current round are still being collected while the units decide, so what a unit sees would depend on its turn.
- **The same thing written twice needs a test that compares the two.** The observations of the older training were slightly different from those of the game, and nobody noticed.
