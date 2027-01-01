# ENERGY

Each player has a stash of energy. Its units fill it when they hold, and they spend it for anything else, so about half of them must hold. This module starts from [standard](../standard/README.md). The idea is of the product owner. What a module is, and how to make one, is in [MODULES.md](../../docs/MODULES.md).

## Rules

- **The energy belongs to the player**, not to its units. One unit can hold forever while a friend moves at every round, because the first one pays for the second. Each player starts with 2 points, and there is no upper limit, unless the option `cap` is on.
- **A unit gives 1 point if it chooses to hold**, at the end of the round, unless it has been captured.
- **Any other order costs 1 point**, whether it succeeds or not: moving, attacking, defending. It is paid before the round. A bad choice is wasted energy **(PO)**.
- **Whoever orders more than it can pay wastes everything**: its energy goes down to zero and nobody goes. The units that have been stopped give nothing, because they have not chosen to hold.
- Only its owner knows how much energy there is.

Why nobody goes, instead of only some of them: by the any-order principle, a result is certain only if enough orders of execution lead to it. Imagine the units spending the energy in every possible order, first come, first served. If it is not enough for all, it is all spent in any order, and each unit is left without it in some of them. To let some go, somebody would have to choose which ones, and that is up to the player. Here the majority cannot decide: three units that share two points would all go, and spend a point that does not exist.

It is fair. Two consequences:
- **A player with one unit moves every second round at most**, because nobody else pays for it. The more units a player has, the more of them can go at the same time.
- **To disturb a unit that holds is worth 2 points.** If it must flee or fight, its player loses the point that it was about to receive, and spends another one. The attack costs 1. With the option `cap`, a player with a full stash loses less, because a part of its energy was going to be wasted.

### Who helps the player

- **The page of the game** shows the energy and the number of orders for the next round, with a warning if they are too many. If they are sent anyway, from the next round on all the pieces hold until they get a new order **(PO)**. Otherwise the same mistake would be repeated at each round.
- **The scripted computer players** never order more than they can pay: whoever sees an enemy goes first. They play as well as with the standard rules, or better.
- **The trained players get no help**: to spend well is what they should learn.

## Options

Those of [standard](../standard/README.md), and a new one:

| Option | Default | Description |
|---|---|---|
| `cap` **(PO)** | `false` | If `true`, a player can never have more energy than units. It is checked at the end of each round, after the captures: whoever grows can save more, and whoever shrinks loses energy too |

With the cap, a player with a full stash can send half of its units at every round, and the others fill it again at once. It is off by default, because the only model that has learnt with it is weak.

## Rewards

Those of [standard](../standard/README.md), and a new one, which is the default: `energy` **(PO)**. It is the reward `attackers`, plus 0.01 for each point of energy. Whoever gives a point earns it, and whoever spends one pays it, even if the order fails.
- **Why**: without it, a unit that holds works for the others and gets almost nothing.
- **Why so little**: among players that stay within their budget, a capture takes 16–30 orders and is worth 0.5. With a much higher price it would never pay to go.
- **Why it has a limit**: once the player has more than a point for each unit, the energy is worth nothing, both for whoever gives it and for whoever spends it. So nobody gets rich by holding forever. The limit has a flaw: above it, a useless order is free (see [19. Dividing the work](experiments/19-dividing-the-work/README.md)).
- **With the cap**, the energy is worth nothing as soon as the stash is full at the end of the round: whatever was spent is already back, and whatever is added is lost. Whoever captures has room for more, so it can earn again.

It does not mention any tactic: it says what the energy is worth, and not who should hold, nor where. To train without it, choose `reward=attackers`.

## Experiments

- **Without any training**: [18. Energy](experiments/18-energy/README.md)
- **With a trained model**: [19. Dividing the work](experiments/19-dividing-the-work/README.md)
- **With two other rewards**: [20. Spending with care](experiments/20-spending-with-care/README.md)
- **With a cap, and without any training**: [21. A cap on the energy](experiments/21-a-cap-on-the-energy/README.md)
- **With a cap, and a model that learns with it**: [22. Learning with the cap](experiments/22-learning-with-the-cap/README.md)

**In short**: a unit alone cannot run away any more, so the games can end. The trained units share the stash, and whoever is next to a rival fights while the others hold or wait. But they stay in camps, whatever their reward is. The price of the energy decides the rest: if a useless order is free, they waste more than half of the energy; if every order has a price, they end up making peace, and the games do not end. With a cap on the energy the same players fight again, and nearly all their games end: they are the best ones at the game with the cap. A model that learns with the cap does not make peace either, but it goes back to the camps and to the waste, because its reward leaves many orders free.

## Trained model

`ppo_model.pt` is the one of [20. Spending with care](experiments/20-spending-with-care/README.md) after 50 epochs, before the players learnt to make peace. It wins about two thirds of the games against two `Hunter`, and it is the strongest one so far. With `cap=true` it wins 43% of them, and the final model of `careful`, which is in the same folder, plays better. Its reward is `careful`, which is only in the folder of that experiment.

## Games to watch

Three equal trained players. The header of the replay viewer shows the energy of each one. The first game is played by the model of the module, the next two by the same model at the end of its training, `standoff` by the model of [22. Learning with the cap](experiments/22-learning-with-the-cap/README.md), and the others by the model of [19. Dividing the work](experiments/19-dividing-the-work/README.md).

| Game | What happens |
|---|---|
| `three-fronts.jsonl` | 400 rounds. The three players are always close to each other, with 108 captures and nine overtakings. Nobody is defeated |
| `peace.jsonl` | 400 rounds. Two players have 16 units each and the third one has 2. Nobody captures anybody, and the energy grows beyond 4,800 points |
| `no-more-peace.jsonl` | 256 rounds. The same three players and the same start as `peace`, but with `cap=true`. 57 captures, and after a tie at 17 units each, one of them slowly wins |
| `standoff.jsonl` | 400 rounds, with `cap=true`. 26 units and 14 face each other from round 98 to round 340 without any capture, while their stashes are often full. Then the battle starts again, and the smaller team is left with one unit |
| `close-game.jsonl` | 112 rounds. Two players have 16 and 19 units after 60 rounds, and the second one slowly wins. 49 captures between the rivals |
| `siege.jsonl` | 277 rounds. From round 110 there are 29 units against 8, and nothing happens. The 8 save up to 146 points of energy, then they spend them all in 30 rounds and they are lost |
| `camp.jsonl` | 400 rounds. Two players stay close until round 180. From round 220 one of them has 33 units, and it does not look for the last one of its rival |
