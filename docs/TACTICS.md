# TACTICS.md

The tactics of war, of board games and of video games, one by one: what each of them is, **which rules make it pay**, which games have it, and whether it exists in MIN-RTS. The same links from the side of the games are in [GAMES.md](GAMES.md).

## How to use it

It is a kind of reverse engineering. Start from a tactic that you would like to see, and go back to the rule that causes it:
1. **Find the tactic** in the tables below.
2. **Read what makes it pay.** That is the cause, and the tactic is only its effect. If it does not pay, no player will learn it.
3. **Look up its games** in [GAMES.md](GAMES.md), and see which rule each of them uses for that. The last column there says what the smallest version of that rule would be here.
4. **Write the rule, never the tactic.** A reward that pays for a pincer teaches a pincer, and it proves nothing (see "How to read a reward" in [EXPERIMENTS.md](EXPERIMENTS.md)).
5. **Ask the laboratory**, then train a model if it deserves it: see [RULES_GUIDE.md](RULES_GUIDE.md).

A tactic can have more than one cause, and one rule can cause many of them. So the best rules to look for are those in the next table.

## The ingredients

These few ingredients are behind most of the tactics. The fewer of them a game needs, the more elegant it is.

| Ingredient | What it causes | In MIN-RTS |
|---|---|---|
| **Hidden information** | Ambush, Scouting, Deception | Yes: two steps of sight. In `blinkers` only what is ahead |
| **Direction**: a front and a back | Flanking, Hammer and anvil | In `facing` and `blinkers` |
| **Being stuck**: whoever fights, or is next to an enemy, cannot leave | Pincer, Hammer and anvil, Pin, Screening | Only through the duels of `facing` |
| **Local numbers**: whoever is more on the spot wins | Concentration of force, Defeat in detail, Mutual protection | Partly: only the units that give an order towards the same cell count |
| **A price for acting** | Saving, Reserve, Timing attack, Armed peace | In `energy` |
| **Something that ends**: food, fuel, health | Siege, Attrition, Cutting the supply, Defence in depth | No |
| **Ground that is worth something** | Map control, Chokepoint, Harassment, Attack on two fronts | No, after the neutral units are gone |
| **Connection**: a group is worth more than its parts | Cutting, Encirclement, Cutting the supply | No |
| **Something precious** | Decapitation, Sacrifice, Breakthrough | No: all the units are equal |
| **Growth** | Expansion, Rush, Turtling | Only at the start: the number of units never changes |
| **Different units** | Combined arms, Kiting, Swarm | No, and it is a choice **(PO)** |
| **More than two players** | Alliance, Balance of power, Letting others fight | Yes, but the models cannot tell one rival from another |

## The shape of an attack

Where the units are when they strike.

| Tactic | What it is | What makes it pay | Games | In MIN-RTS |
|---|---|---|---|---|
| **Pincer** | Two groups close on the enemy from two sides. Hannibal at Cannae, 216 BC | The target has fewer ways out, or it is weaker when it is attacked from two sides | Chess, Hnefatafl, Advance Wars, Battle for Wesnoth, Total War | **It pays, but nobody learns it by itself.** The laboratory counts it, see [2. Coordination](../modules/standard/experiments/2-coordination/README.md) |
| **Flanking** | Attacking from the side or from behind. Jackson at Chancellorsville, 1863 | A unit has a front, or its cover works from one side only | Battle for Wesnoth, XCOM, Company of Heroes, Total War, Counter-Strike | **Yes**, in the module `facing`, without any reward for it |
| **Encirclement** | Closing every way out, and only then finishing. Stalingrad, 1942 | Whoever is surrounded cannot leave, or it gets no supply | Diplomacy, Ants, Go, Hnefatafl, Panzer General, Hearts of Iron IV | Partly. It stops a unit from fleeing, but it does nothing by itself: see "Enclosure" in [ROADMAP.md](ROADMAP.md) |
| **Hammer and anvil** | One group holds the enemy in place, another one strikes it. Alexander the Great at Gaugamela, 331 BC | Whoever is fighting can neither turn nor leave | Battle for Wesnoth, Company of Heroes, Total War | **Yes**, in `facing`: two units lock each other, and a third one breaks the duel from behind |
| **Concentration of force** | Being more than the enemy in one place, even if not everywhere. Players call it focus fire | The local numbers decide, and whoever is more loses less | Diplomacy, Ants, Generals.io, Planet Wars, Advance Wars, StarCraft | Partly. Numbers win a contest, but against a lone unit a second attacker adds nothing, unless it closes a way out |
| **Oblique order** | The strong side strikes, the weak one stays back. Epaminondas at Leuctra, 371 BC | Distance delays the weak side, and the battle is decided before it arrives | Total War | Not seen |
| **Breakthrough** | Piercing a line in one point and pouring through it. Sedan, 1940 | There is a line that cannot be walked around, and something precious behind it | Diplomacy, Panzer General, Hearts of Iron IV | No: there is no line, and nothing precious behind it |
| **Defeat in detail** | Beating the parts of a bigger enemy one at a time. Napoleon in Italy, 1796 | The parts are too far to help each other, and moving together costs little | Ants, Generals.io, Total War, Hearts of Iron IV | Not measured |
| **Swarm** | Many cheap units instead of a few good ones | Cheap units, quickly replaced, and room for all of them to fight at once | StarCraft, Supreme Commander, They Are Billions | No: all the units are equal |
| **Decapitation** | Going straight for the one thing that decides the game | One unit or one cell is worth the whole game | Generals.io, Chess, Hnefatafl, Stratego, Supreme Commander | No: all the units are worth the same |

## Holding the ground

How a smaller force resists, or a bigger one avoids risks.

| Tactic | What it is | What makes it pay | Games | In MIN-RTS |
|---|---|---|---|---|
| **Chokepoint** | Fighting where the enemy cannot use all its units. Leonidas at Thermopylae, 480 BC | Obstacles, and a limit to how many can attack at once | Advance Wars, StarCraft, Age of Empires II, They Are Billions, Counter-Strike | Possible, thanks to the holes. The laboratory counts it, but the models use it little |
| **Turtling** | Staying behind good defences while growing in peace | Defending is cheaper than attacking, and whoever waits grows anyway | Risk, Age of Empires II, Supreme Commander, Stronghold, Clash Royale | **Yes**, in the module `energy`: the units stay in camps, with nearly any reward |
| **Defence in depth** | Giving ground little by little, until the attack is exhausted. Kursk, 1943 | Whoever attacks gets weaker with the distance or with the time | Company of Heroes, Rise of Nations, Hearts of Iron IV | No: an attack never gets tired |
| **Mutual protection** | Units that cover each other, such as a phalanx | Two units together are safer than the sum of the two | Diplomacy, Ants, Slay, Chess, Go, Fire Emblem | The rule is there, but a unit saves itself alone for free, so it rarely needs a friend |
| **Wall-in** | Closing an entrance with buildings or with units | Obstacles can be created, and they take time to break | StarCraft, Warcraft III, Age of Empires II, They Are Billions | Possible between two holes, but not seen |
| **Screening** | A thin line of weak units that hides or protects the strong ones | Passing next to an enemy slows down, or what is behind it is not visible | Battle for Wesnoth, Panzer General, Civilization | No: a unit slows down nobody |
| **Siege** | Cutting off an enemy that cannot be attacked, and waiting. Caesar at Alesia, 52 BC | Whoever is closed in consumes something that it cannot replace | Age of Empires II, Total War, Stronghold, Hearts of Iron IV | Only in appearance. In `energy` two camps face each other for hundreds of rounds, but waiting hurts nobody |
| **Reserve** | Keeping some units out of the battle, to decide it later | Whoever has gone in cannot easily come back, and the right moment is not known in advance | Risk, Panzer General, Total War, Clash Royale | Partly, in `energy`: who is far from a rival holds more often, but there are no lasting roles |

## Movement, time and information

When to strike, and what the others know.

| Tactic | What it is | What makes it pay | Games | In MIN-RTS |
|---|---|---|---|---|
| **Ambush** | Waiting in hiding for somebody to pass. Teutoburg Forest, 9 AD | Hidden positions, and an advantage for whoever was still | XCOM, Frozen Synapse, Company of Heroes, Dota 2 and League of Legends, Counter-Strike | **Yes**, in the module `blinkers`, but as a habit: the units arrive unseen, and nobody waits |
| **Scouting** | Spending a unit to know more | What is hidden would change the plan, and a scout is cheap | Generals.io, Stratego, StarCraft, Age of Empires II, Dota 2 and League of Legends | Not seen, although nobody sees farther than two steps |
| **Deception** | Making the enemy believe something false: a feint, a bluff. Operation Fortitude, 1944 | The enemy sees a part of the truth, and it must react to it | Diplomacy, Stratego, Poker, Counter-Strike | Not seen. See "Footprints" and "A glance is a word" in [ROADMAP.md](ROADMAP.md) |
| **Feigned retreat** | Fleeing on purpose, so that the enemy breaks its formation. Hastings, 1066 | Whoever chases leaves a good position | Total War, Dota 2 and League of Legends | Not seen: whoever chases risks almost nothing |
| **Kiting** | Hitting from far and stepping back, again and again. The Parthians at Carrhae, 53 BC | Different ranges, and different speeds | StarCraft, Warcraft III, Age of Empires II, Dota 2 and League of Legends | No: everybody has the same speed, and reaches one cell |
| **Harassment** | Small raids that cost the enemy more than they cost you | Something precious is far from the army, and the raiders can escape | Command & Conquer, StarCraft, Warcraft III, Age of Empires II, Rise of Nations | A seed of it in `energy`: whoever disturbs a unit that holds spends 1 point, and makes its rival lose 2 |
| **Rush** | Attacking before the enemy is ready | A few early units can decide the game, and defences arrive later | Ants, Generals.io, Command & Conquer, StarCraft, Age of Empires II | Partly: whoever expands faster is already ahead after 20 rounds |
| **Timing attack** | Striking in the short moment when you are stronger | The strength of the players grows by steps, and at different times | Planet Wars, StarCraft, Warcraft III, Counter-Strike, Clash Royale | Possible in `energy`, with a full stash against an empty one. Not measured |
| **Counterattack** | Striking just after the enemy has attacked | An attack leaves whoever made it exposed, far, or without energy | Planet Wars, Chess, Advance Wars, Clash Royale | Possible, if whoever fails must rest: see [7. Ideas for new rules](../modules/standard/experiments/7-ideas-for-rules/README.md) |
| **Initiative** | Forcing the enemy to answer, move after move. Go players call it sente | Ignoring a threat costs more than making it | Chess, Go, Othello, StarCraft | Weak: everybody acts at the same time |
| **Zugzwang** | The enemy would like to do nothing, but it must move, and any move hurts | Nobody can pass | Chess, Othello | No: a unit can always hold |
| **Attack on two fronts** | Threatening many places, so that the enemy cannot be everywhere | Defending needs units or attention, and both are limited | StarCraft, Supreme Commander, Rise of Nations, Dota 2 and League of Legends, Counter-Strike | Not seen. Programs have no limit to their attention, so only the units can be too few |
| **Fork** | One move that makes two threats | Only one of them can be answered | Chess, Go | No: both the targets can answer at the same time |
| **Pin** | Keeping a unit where it is, because leaving would cost more | A unit protects something, or it cannot leave while it is under fire | Diplomacy, Chess, Company of Heroes | **It exists**: a defender under attack cannot defend. The laboratory counts it |

## Growth and resources

How a player gets stronger, or makes the others weaker.

| Tactic | What it is | What makes it pay | Games | In MIN-RTS |
|---|---|---|---|---|
| **Expansion** | Growing as fast as possible, and defending later | Early growth multiplies, and the others cannot punish it in time | Ants, Generals.io, Planet Wars, Halite III, Civilization, The Battle of Polytopia, StarCraft | **Yes**, in every module: the trained models gather the neutral units before anything else |
| **Map control** | Owning the ground that matters, without destroying the enemy | The ground gives something, and it takes presence to keep it | Go, Risk, StarCraft, Company of Heroes, Hearts of Iron IV, Dota 2 and League of Legends | No: once the neutral units are gone, no cell is better than another |
| **Cutting** | Dividing the enemy into groups that cannot help each other | Being connected is worth something | Slay, Go, Hex, Company of Heroes | No: nothing connects the units |
| **Cutting the supply** | Starving an army instead of fighting it. The Atlantic convoys, 1939–1945 | The units need something that travels along a line | Slay, Panzer General, Company of Heroes, Rise of Nations, Hearts of Iron IV | No: each unit needs nothing |
| **Scorched earth** | Destroying what the enemy could use. Russia, 1812 | An invader lives on what it finds | Civilization, Supreme Commander | No: there is nothing to destroy |
| **Attrition** | Winning by losing less at each exchange, even if slowly. Verdun, 1916 | Losses are permanent, or replacing them is slow | Chess, Advance Wars, Homeworld, Hearts of Iron IV | **Yes**: see the game `attrition` of the module `standard` |
| **Sacrifice** | Giving something up to gain more elsewhere | Different things have different values: a unit, a place, a moment | Chess, Go, Othello, Fire Emblem | Not seen: every unit is worth the same, at any moment |
| **Combined arms** | Different units that cover each other's weak points | Each kind of unit beats some and loses to others | Advance Wars, Fire Emblem, Panzer General, StarCraft, Age of Empires II, Company of Heroes | No: there is one kind of unit. New features should belong to the map, not to special units **(PO)** |
| **Saving** | Keeping the resources for a bigger blow, or spending them at once | A resource that grows with time, and a reason not to keep it forever | Slay, Counter-Strike, Clash Royale | **Yes**, in `energy`. Without a limit it leads to peace: see [20. Spending with care](../modules/energy/experiments/20-spending-with-care/README.md) |

## More than two players

What appears only if there is somebody else.

| Tactic | What it is | What makes it pay | Games | In MIN-RTS |
|---|---|---|---|---|
| **Alliance** | Fighting together for a while, although only one can win | Two weak players can stop a strong one, and they can recognise each other | Diplomacy, Risk, Civilization | Not seen. The models cannot tell one rival from another |
| **Betrayal** | Breaking an agreement at the right moment | An agreement exists, but no rule enforces it | Diplomacy, Risk | No: nobody makes agreements |
| **Balance of power** | Everybody against whoever is ahead. Europe against Napoleon | Everybody knows who is ahead, and can reach it | Diplomacy, Risk, Civilization | Not seen: a player knows the total number of units, but not who has them |
| **Letting others fight** | Waiting while two rivals weaken each other, then taking everything | A battle costs something to the winner too | Generals.io, Planet Wars, Risk, Dota 2 and League of Legends | Little: a capture costs nothing to the winner, who gains a unit |
| **Armed peace** | Nobody attacks, because whoever starts loses. The Cold War | Attacking costs more than waiting, for everybody | Halite III, Risk, Civilization | **Yes**, and it is a problem: in `energy` the games stopped ending |

## Where to start

**Proposals of the assistant.** The first one is saved for later **(PO)**: see "Close contact" in [ROADMAP.md](ROADMAP.md). The others are not decided. They are the rules that seem to give the most tactics for the smallest change. None has been tried, so the effects are guesses.

| Rule | Taken from | What it could cause | Why it is interesting here |
|---|---|---|---|
| **Close contact**: whoever is next to a rival cannot step into another cell next to a rival. It can still attack, or step away from all of them | Battle for Wesnoth | Pincer, Encirclement, Screening | It touches the strongest habit of the units, which is to flee for free. One hunter leaves three ways out of six, and two hunters on opposite sides leave none. It adds no number and no new order. Each hunter would be stuck too |
| **Company**: no order to attack, and the local majority wins | Ants | Mutual protection, Concentration of force, Defeat in detail | It removes a rule instead of adding one. It is already in [ROADMAP.md](ROADMAP.md) |
| **Nowhere to go**: whoever loses a contest must leave its cell, and it is captured only if it has no free cell | Diplomacy, Hearts of Iron IV | Encirclement, Chokepoint | The holes of the map would matter at last. The risk is that the games get even longer |
| **Lonely units get nothing**: in the module `energy`, a unit that holds gives energy only if it is next to a friend | Slay, Rise of Nations | Cutting, Cutting the supply, Pincer | A lone unit that flees would soon stop. The risk is that it rewards the camps, which are already too many |
| **Ground that gives something** | The Battle of Polytopia, Company of Heroes | Map control, Attack on two fronts, Harassment | It is the most common reason to move in these games, and it could cure the camps. A module cannot have properties of the cells yet |

The first one comes first because a module can do it today, and the laboratory can tell in a minute if it catches the units that flee.

## How much to trust this list

It was written by the assistant on 2027-01-01, mostly from general knowledge. The column about MIN-RTS comes from our experiments: "not seen" means that nobody has noticed it, and not that somebody has looked for it. The games are examples and not a complete list, and "what makes it pay" is an opinion, although a common one. The examples from history are simplified: for instance, historians still discuss whether the retreat at Hastings was a trick.

To add a tactic, or a game to a tactic, change both files: a test checks that they agree (`python/tests/test_docs.py`).
