"""
PPO training for MIN-RTS, in self-play: one network controls all the units of all the players.

The games are played by the JS engine (see game_batch.py), so the rules are those of the
module chosen with the option "module", or those of the standard game.

Usage (from the folder python/):
    python -m minrts.train_ppo --name my-model
    python -m minrts.train_ppo --name narrow-front module=facing front=1

The arguments without dashes are the options of the server (see README.md). The results are
in the folder modules/<module>/trainings/<name>/: the model, the metrics, a copy of the
modules, some games of the final model, and one folder for each checkpoint, with the model
and a game of that moment.
"""

import argparse
import json
import os
import time

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

from .game_batch import OVER, PLAYING, VICTORY, GameBatch
from .modules import MODULES, copy_modules, get_training_folder
from .policy import ActorCritic
from .rollout import Experience, collect

DEFAULT_PLAYERS = "External,External,External"
OPPONENTS = ["Drunkard", "Aggressive", "Hunter"]  # computer players that evaluate the model


def update(model: ActorCritic, optimizer: torch.optim.Optimizer, experience: Experience,
           passes: int = 4, minibatch_size: int = 2048, clip_eps: float = 0.2,
           vf_coeff: float = 0.5, ent_coeff: float = 0.01, max_grad_norm: float = 0.5) -> dict:
    """Improve the model with the clipped objective of PPO. Returns the average metrics."""
    observations, actions, old_log_probs, advantages, returns = map(torch.as_tensor, experience)
    actions = actions.long()
    advantages = (advantages - advantages.mean()) / (advantages.std() + 1e-8)
    metrics: list = []
    for _ in range(passes):
        for rows in torch.randperm(len(actions)).split(minibatch_size):
            log_probs, values = model(observations[rows].float())
            ratio = (log_probs.gather(-1, actions[rows].unsqueeze(-1)).squeeze(-1) - old_log_probs[rows]).exp()
            clipped_ratio = ratio.clamp(1.0 - clip_eps, 1.0 + clip_eps)
            policy_loss = -torch.min(ratio * advantages[rows], clipped_ratio * advantages[rows]).mean()
            value_loss = F.mse_loss(values, returns[rows])
            entropy = -(log_probs.exp() * log_probs).sum(dim=-1).mean()

            optimizer.zero_grad()
            (policy_loss + vf_coeff * value_loss - ent_coeff * entropy).backward()
            nn.utils.clip_grad_norm_(model.parameters(), max_grad_norm)
            optimizer.step()
            clip_fraction = ((ratio - 1.0).abs() > clip_eps).float().mean()
            metrics.append([policy_loss.item(), value_loss.item(), entropy.item(), clip_fraction.item()])
    names = ["policy_loss", "value_loss", "entropy", "clip_fraction"]
    return dict(zip(names, np.mean(metrics, axis=0).tolist()))


def evaluate(act, opponent: str, games: int, max_rounds: int, options: dict, workers: int = 1) -> float:
    """Play some games as the first player, against computer players of one type.
    Returns the share of the games that have been won."""
    players = options.get("players", DEFAULT_PLAYERS).split(",")
    options = {**options, "players": ",".join(["External"] + [opponent] * (len(players) - 1))}
    wins, is_over = 0, np.zeros(games, dtype=bool)
    with GameBatch(games, workers, max_rounds, options) as batch:
        while not is_over.all():
            state = batch.step(act(batch.state.observations)[0])
            # Only the first game of each place counts, otherwise the short games would weigh more
            wins += int(((state.outcomes == OVER) & (state.results[:, 0] == VICTORY) & ~is_over).sum())
            is_over |= state.outcomes != PLAYING
    return wins / games


def record_game(act, folder: str, max_rounds: int, options: dict) -> None:
    """Record one game into a folder, to be watched in replay.html."""
    options = {**options, "record": "true", "recordings": folder}
    with GameBatch(1, max_rounds=max_rounds, options=options) as batch:
        while batch.step(act(batch.state.observations)[0]).outcomes[0] == PLAYING:
            pass


def train(output: str, options: dict, epochs: int, games: int, workers: int, rounds: int,
          max_rounds: int, learning_rate: float, gamma: float, lam: float,
          checkpoint_every: int, evaluation_games: int, final_games: int) -> ActorCritic:
    """Train a new model. Everything about it is saved into the output folder."""
    if os.path.exists(os.path.join(output, "ppo_model.pt")):
        raise SystemExit(f"There is already a trained model in {output}. Choose another name")
    os.makedirs(output, exist_ok=True)
    options = {"players": DEFAULT_PLAYERS, "seed": 1, **options}
    evaluation_options = {**options, "seed": 90_000_000}  # never seen during the training
    modules = os.path.abspath(os.path.join(output, "modules"))
    copy_modules(options.get("modules", MODULES), modules)
    published_options = {name: value for name, value in options.items() if name != "modules"}  # no local path
    options["modules"] = evaluation_options["modules"] = modules

    torch.set_num_threads(1)  # the network is so small that many threads only wait for each other
    torch.manual_seed(int(options["seed"]))
    log: list = []
    start = time.time()
    with GameBatch(games, workers, max_rounds, options) as batch:
        model = ActorCritic(batch.description["observationSize"])
        optimizer = torch.optim.Adam(model.parameters(), lr=learning_rate, eps=1e-5)
        for epoch in range(1, epochs + 1):
            # The steps get smaller and smaller, so that the model settles down
            optimizer.param_groups[0]["lr"] = learning_rate * max(0.1, 1 - (epoch - 1) / epochs)
            experience, statistics = collect(batch, model.act, rounds, gamma, lam)
            metrics = {"epoch": epoch, **statistics, **update(model, optimizer, experience)}
            if epoch % checkpoint_every == 0 or epoch == epochs:
                for opponent in OPPONENTS:
                    metrics["vs_" + opponent.lower()] = evaluate(
                        model.act, opponent, evaluation_games, max_rounds, evaluation_options, workers)
                folder = os.path.join(output, f"epoch-{epoch:04d}")
                record_game(model.act, folder, max_rounds, evaluation_options)
                torch.save(model.state_dict(), os.path.join(folder, "ppo_model.pt"))
            metrics["seconds"] = round(time.time() - start, 1)
            log.append(metrics)
            print(" ".join(f"{name}={value:.3g}" if isinstance(value, float) else f"{name}={value}"
                           for name, value in metrics.items()), flush=True)

            # Whatever happens, nothing is lost
            torch.save(model.state_dict(), os.path.join(output, "ppo_model.pt"))
            with open(os.path.join(output, "metrics.json"), "w", encoding="utf-8") as file:
                json.dump({"options": published_options, "games": batch.description, "epochs": log}, file, indent=2)
    for index in range(final_games):
        record_game(model.act, os.path.join(output, "final-games"), max_rounds,
                    {**evaluation_options, "seed": evaluation_options["seed"] + 1 + index})
    return model


def main():
    parser = argparse.ArgumentParser(description="Train a MIN-RTS player")
    parser.add_argument("options", nargs="*", metavar="option=value", help="options of the server, such as length=9")
    parser.add_argument("--name", required=True, help="name of this training: its folder is modules/<module>/trainings/<name>/")
    parser.add_argument("--epochs", type=int, default=250)
    parser.add_argument("--games", type=int, default=128, help="games at the same time")
    parser.add_argument("--workers", type=int, default=4, help="processes that play the games")
    parser.add_argument("--rounds", type=int, default=32, help="rounds of each game in one epoch")
    parser.add_argument("--max-rounds", type=int, default=400, help="rounds after which a game is stopped")
    parser.add_argument("--learning-rate", type=float, default=1.5e-3,
                        help="size of the first steps. The last ones are ten times smaller")
    parser.add_argument("--gamma", type=float, default=0.99)
    parser.add_argument("--lam", type=float, default=0.95)
    parser.add_argument("--checkpoint-every", type=int, default=50,
                        help="epochs between two checkpoints: each one evaluates the model, and saves it with a game")
    parser.add_argument("--evaluation-games", type=int, default=96)
    parser.add_argument("--final-games", type=int, default=4, help="recorded games of the final model")
    args = vars(parser.parse_args())
    if not all("=" in option for option in args["options"]):
        parser.error("write each option of the server as name=value")
    args["options"] = dict(option.split("=", 1) for option in args["options"])
    module = args["options"].get("module", "standard")
    output = get_training_folder(module, args.pop("name"), args["options"].get("modules", MODULES))
    train(output, **args)
    print(f"The results are in {output}. To play against this model in the browser, copy its "
          f"ppo_model.pt to the folder of the module, then run: python -m minrts.export_model {module}")


if __name__ == "__main__":
    main()
