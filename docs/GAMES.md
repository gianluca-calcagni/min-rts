# GAMES.md

The strategy games that are worth studying, and what each of them encourages. For each one: the rules that matter, the tactics that they cause, and **the smallest rule that would give MIN-RTS the same feeling**. The same links from the side of the tactics are in [TACTICS.md](TACTICS.md).

## How to use it

- **If you like how a game feels**, find it here and read its last column. Do not copy the whole game: two or three rules are usually enough for its flavour, and everything else is decoration. Then make a module with the smallest one of them (see [MODULES.md](MODULES.md)), and check with the laboratory if it causes the same tactics.
- **If a game and its copy play differently**, you have learnt which of its rules you had underestimated. It is worth an experiment too.
- **If you are balancing a game**, go to the last section.

The last column contains ideas and not plans: most of them have not been tried. A rule that is already in a module, or in [ROADMAP.md](ROADMAP.md), says so.

## Close to MIN-RTS

Few rules, equal units, and a lot of emergence. They are the best ones to imitate.

| Game | The rules that matter | What it encourages | The smallest version here |
|---|---|---|---|
| **Diplomacy** | All the units are equal, and all the orders are simultaneous. A unit can support a friend without moving, and a support is cut by attacking who gives it. Whoever is pushed away cannot retreat to the cell of the attacker, nor to a contested one | Encirclement, Concentration of force, Breakthrough, Mutual protection, Deception, Pin, Alliance, Betrayal, Balance of power | An order "support": one more voice for the contest of a friend, without leaving the cell. It is almost our defence, but it works for the attacks too |
| **Ants** | A programming contest of 2011. Nobody orders to attack: among the ants within range of each other, those that are fewer on the spot die. One against one, both die | Encirclement, Concentration of force, Defeat in detail, Mutual protection, Rush, Expansion | Each unit counts who is next to it, and the local majority wins. It is the idea "Company" in [ROADMAP.md](ROADMAP.md) |
| **Generals.io** | Each cell holds an army, and it must leave one soldier behind. The ground grows slowly, the cities quickly. Whoever takes a general gets all its land. Everything is in the fog | Concentration of force, Defeat in detail, Decapitation, Scouting, Rush, Expansion, Letting others fight | One unit of each player is the general: if it is captured, all its team changes side |
| **Planet Wars** | The contest version of *Galcon*, 2010. The planets produce ships, and a fleet in flight cannot change its mind. The farther the target, the more it has grown on arrival | Concentration of force, Timing attack, Counterattack, Expansion, Letting others fight | Long orders: a unit that leaves for a far cell cannot stop until it arrives |
| **Halite III** | Ships that gather a resource. Moving burns some of it, and two ships that collide both sink. Whoever works near some enemies gathers more | Expansion, Armed peace | Units that are lost by both players when they want the same cell. The price of moving is already in the module `energy` |
| **Slay** | An island of hexagons. Each group of connected cells has its own money, and it pays the wages of its men. A group that is cut in two has two small purses, and it can go bankrupt | Mutual protection, Cutting, Cutting the supply, Saving | A stash of energy for each connected group of units, and not for each player: cutting a group divides its energy |

## Abstract games and board games

The oldest ones, and the most studied. Nothing is hidden, except where it is written.

| Game | The rules that matter | What it encourages | The smallest version here |
|---|---|---|---|
| **Chess** | One move at a time, pieces of different value, and a king that decides the game. Nobody can pass | Pincer, Decapitation, Mutual protection, Counterattack, Initiative, Zugzwang, Fork, Pin, Attrition, Sacrifice | One unit that decides the game, as in *Generals.io*. The forks need alternate moves, so they would not come |
| **Go** | Equal stones that never move. A group without free cells is captured, and whoever surrounds an area owns it | Encirclement, Mutual protection, Initiative, Fork, Map control, Cutting, Sacrifice | A group without any free cell around it is captured: see "Enclosure" in [ROADMAP.md](ROADMAP.md) |
| **Hnefatafl** | A piece is captured between two enemies on opposite sides. The king must escape, and its enemies are about twice as many | Pincer, Encirclement, Decapitation | A unit is captured only if it is attacked from two opposite sides. Nobody could capture alone |
| **Othello** | Whoever is between two enemies changes side. Having many pieces early is often bad, because they give more moves to the enemy | Initiative, Zugzwang, Sacrifice | Whoever is in a line between two rivals changes side, without any order to attack |
| **Hex** | The first one that connects its two sides wins. There is always exactly one winner | Cutting | The goal is to connect two places with a chain of units, and not to capture everybody. A draw is not possible |
| **Stratego** | The rank of each piece is secret until it fights. Somewhere there is a flag | Decapitation, Scouting, Deception | Units with a secret: who is the general, for example |
| **Risk** | Dice, and a bonus for each whole continent. The defenders are strong, and everybody can talk | Turtling, Reserve, Map control, Alliance, Betrayal, Balance of power, Letting others fight, Armed peace | An area that gives new units to whoever holds all of it |
| **Poker** | Hidden cards, and a price for staying in the game | Deception | No map, so only the idea: a way to bet on what the others do not know |

## Turn-based and tactical video games

Few units, and each one matters.

| Game | The rules that matter | What it encourages | The smallest version here |
|---|---|---|---|
| **Advance Wars** | Clear counters between the units, and a damaged unit hits less. So whoever strikes first has an advantage | Pincer, Concentration of force, Chokepoint, Counterattack, Attrition, Combined arms | A unit that was just attacked is weaker in the next round |
| **Battle for Wesnoth** | Hexagons. Whoever arrives next to an enemy must stop, because each unit controls the six cells around itself. Some units do double damage if a friend is on the opposite side of the target | Pincer, Flanking, Hammer and anvil, Screening | Whoever is next to a rival cannot step into another cell next to a rival. Two hunters on opposite sides would be enough to stop a unit that flees: see "Where to start" in [TACTICS.md](TACTICS.md) |
| **Fire Emblem** | Each weapon beats another one, friends side by side are stronger, and whoever dies is lost forever | Mutual protection, Sacrifice, Combined arms | A unit with a friend next to it counts as two when it defends |
| **XCOM** | Cover works from one side only, and whoever waits can shoot at whoever moves | Flanking, Ambush | A unit that was holding wins against one that has just arrived |
| **Frozen Synapse** | Everybody plans, then everything happens at the same time. Whoever stands still and aims has the advantage | Ambush | The same as above. The plans at the same time are already there |
| **Panzer General** | Hexagons again: units that dig in with time, limited fuel and shots, and weather | Encirclement, Breakthrough, Screening, Reserve, Cutting the supply, Combined arms | The longer a unit holds, the more attackers it takes to capture it |
| **Civilization** | Cities that grow, science, diplomacy. Most of the game is peace | Screening, Expansion, Scorched earth, Alliance, Balance of power, Armed peace | Too big to imitate. One idea: the cells around a unit belong to its player |
| **The Battle of Polytopia** | A small *Civilization*: villages to take, and few turns | Expansion | Some cells that give a new unit to whoever stays on them: see "Places where new units appear" in [ROADMAP.md](ROADMAP.md) |

## Real-time strategy

Economy and war at the same time, and never enough attention for both.

| Game | The rules that matter | What it encourages | The smallest version here |
|---|---|---|---|
| **Command & Conquer** | Few harvesters that cross the map alone, and quick tanks | Harassment, Rush | Some precious units that must travel |
| **StarCraft** | Three different sides. The workers are fragile, the high ground is an advantage, and some units can jump over the front | Concentration of force, Swarm, Chokepoint, Wall-in, Scouting, Kiting, Harassment, Rush, Timing attack, Initiative, Attack on two fronts, Expansion, Map control, Combined arms | Cells where a defender counts as two, like a ramp |
| **Warcraft III** | Heroes that grow by fighting, neutral monsters to hunt, and an upkeep: whoever has a big army earns less | Wall-in, Kiting, Harassment, Timing attack | The bigger a team, the less energy each unit gives |
| **Age of Empires II** | Four resources, walls, and a clear counter for each unit | Chokepoint, Turtling, Wall-in, Siege, Scouting, Kiting, Harassment, Rush, Combined arms | Units that can close a cell for a few rounds |
| **Supreme Commander** | Huge armies, and a commander whose death can end the game. The wrecks of a battle can be recycled by whoever holds the field | Swarm, Decapitation, Turtling, Attack on two fronts, Scorched earth | The cell of a capture gives energy to whoever stands there |
| **Company of Heroes** | The ground gives the resources, but only if it is connected to the base. Cover works from one side, and a machine gun stops whoever is in front of it | Flanking, Hammer and anvil, Defence in depth, Ambush, Pin, Map control, Cutting, Cutting the supply, Combined arms | Whoever is attacked from the front cannot move. In `facing` it already happens with the duels |
| **Rise of Nations** | Borders: whoever is in the territory of somebody else loses health, without a supply wagon | Defence in depth, Harassment, Attack on two fronts, Cutting the supply | Far from its friends, a unit gives no energy. A lone unit that flees would get tired |
| **Homeworld** | One fleet that goes on from a battle to the next one. Ships can be stolen from the enemy | Attrition | Capturing instead of destroying: it is already our rule |
| **Total War** | The morale decides: a unit attacked from behind flees long before it dies | Pincer, Flanking, Hammer and anvil, Oblique order, Defeat in detail, Siege, Reserve, Feigned retreat | The module `facing`, where direction matters more than numbers |
| **Stronghold** | Castles, food, and long sieges | Turtling, Siege | A group that is surrounded gets no energy from its units on hold |
| **They Are Billions** | One player against a horde. One breach, and the infection spreads by itself | Swarm, Chokepoint, Wall-in | A third player that only expands. It is unfair, but a good test for the defences |
| **Hearts of Iron IV** | Front lines and supply. A division that is surrounded gets weaker, and it is destroyed if it has nowhere to retreat | Encirclement, Breakthrough, Defeat in detail, Defence in depth, Siege, Map control, Cutting the supply, Attrition | As in *Diplomacy*: whoever loses a contest must leave, and it is captured if it has nowhere to go |

## Action games with a strategy

Small teams, fast decisions, and economies made of time.

| Game | The rules that matter | What it encourages | The smallest version here |
|---|---|---|---|
| **Dota 2 and League of Legends** | Two teams of five. The map is dark without wards, being alone is dangerous, and killing somebody on a long streak is worth more | Ambush, Scouting, Feigned retreat, Kiting, Attack on two fronts, Map control, Letting others fight | Lighthouses that one player can place: see "Lighthouse" in [ROADMAP.md](ROADMAP.md) |
| **Counter-Strike** | Two places to attack, and too few defenders for both. What a team spends in a round is missing in the next one | Flanking, Chokepoint, Ambush, Deception, Timing attack, Attack on two fronts, Saving | Two cells to hold, and one of them is enough to win |
| **Clash Royale** | An energy that grows by itself up to ten points. A full bar is wasted, so nobody can wait forever, but whoever spends first can be punished | Turtling, Reserve, Timing attack, Counterattack, Saving | The option `cap` of the module `energy` is the same idea. The difference is that here the energy comes by itself, and there it comes from who holds |

## What the games teach about balance

Every strategy game must solve the same few problems. These are the usual answers, and ours:

| Problem | How the games solve it | In MIN-RTS |
|---|---|---|
| **Whoever is ahead wins more and more** | A big army costs more (*Warcraft III*). Attacking from far is harder (*Planet Wars*). The others unite (*Diplomacy*, *Risk*). Whoever beats a leader earns more (*Dota 2 and League of Legends*) | No brake. See the game `snowball` of the module `standard` |
| **The game does not end** | One precious target (*Chess*, *Generals.io*). A goal that is not destruction (*Hex*, *Stratego*). Something that runs out (*Stronghold*). Ground that slowly decides (*Company of Heroes*) | The main problem of the project: see "Stale games" in [ROADMAP.md](ROADMAP.md) |
| **Nobody dares to attack** | Waiting wastes something (*Clash Royale*). Whoever waits loses ground (*Company of Heroes*, *StarCraft*). Whoever strikes first has an advantage (*Advance Wars*) | The option `cap` of the module `energy` cured the peace, but not the camps |
| **Whoever attacks always wins** | Cover, high ground and walls (*XCOM*, *StarCraft*, *Age of Empires II*). Time to react, because the attack comes from far (*Planet Wars*) | With `majority`, a defender and an attacker cancel each other |
| **One strategy beats all the others** | Circles: each one beats another and loses to a third, both among the units (*Fire Emblem*, *Age of Empires II*) and among the plans: a rush beats whoever expands, who beats whoever defends, who beats the rush (*StarCraft*) | Not studied. A test: let each scripted player face all the others, and look for a circle |
| **Whoever moves first has an advantage** | Everybody acts at the same time (*Diplomacy*, *Frozen Synapse*), or whoever starts pays for it (*Go*, where the other one gets some points) | Solved by the any-order principle: see [ARCHITECTURE.md](ARCHITECTURE.md) |
| **Two against one** | Secrets and broken promises (*Diplomacy*), or only two sides | Not studied |
| **Chance decides too much** | Nothing is random (*Chess*, *Go*), or there are many small random events instead of a few big ones | Nothing is random after the start |

Three lessons come back again and again:
- **A brake works best if it comes from the rules by itself**, such as the distance or the upkeep. Players dislike a help that appears just because somebody is losing. Designers discuss it at length: see [Anti-Snowball Design](https://waywardstrategy.com/2020/07/06/anti-snowball-design/).
- **A resource that can be saved needs a reason to spend it.** Nearly all the games have one: a cap, a decay, or an enemy who gets there first. We learnt it with the energy.
- **Balanced is not the same as interesting.** Two players who never meet are perfectly balanced. Measure also how often the leader changes, and how the games end.

## How much to trust this list

It was written by the assistant on 2027-01-01, mostly from general knowledge. The rules of *Diplomacy*, *Ants*, *Planet Wars*, *Halite III*, *Slay*, *Hnefatafl*, *Battle for Wesnoth*, *Frozen Synapse*, *Company of Heroes* and *Rise of Nations* were compared with what can be found online, often in guides by their players. Those of *Generals.io* were only confirmed in part. The games change with their versions, so check a rule before building on it.
