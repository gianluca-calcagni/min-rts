"""Tests for minrts.train_ppo and minrts.policy. They need PyTorch, but they do not train any model."""

import numpy as np
import pytest

torch = pytest.importorskip("torch")

from minrts.policy import ActorCritic
from minrts.rollout import Experience
from minrts.train_ppo import evaluate, record_game, update


def test_actions_of_the_network():
    torch.manual_seed(1)
    observations = np.random.default_rng(1).integers(0, 2, (50, 140))
    model = ActorCritic()
    actions, log_probs, values = model.act(observations)
    assert actions.shape == log_probs.shape == values.shape == (50,)
    assert set(actions) <= set(range(7)) and (log_probs < 0).all()
    assert (model.act(observations, True)[0] == model.act(observations, True)[0]).all()

    # A model that has never seen the directions ignores them, because they are the last numbers
    longer_observations = np.concatenate([observations, np.ones((50, 114), dtype=int)], axis=1)
    assert (model.act(longer_observations, True)[0] == model.act(observations, True)[0]).all()


def test_update_prefers_what_went_well():
    """Artificial numbers: the action 3 is always good, and all the others are bad."""
    torch.manual_seed(1)
    rng = np.random.default_rng(1)
    observations = rng.integers(0, 2, (512, 140)).astype("u1")
    model = ActorCritic()
    actions, log_probs, _ = model.act(observations)
    advantages = np.where(actions == 3, 1.0, -1.0).astype("f4")
    before = model(torch.as_tensor(observations).float())[0][:, 3].mean().item()
    metrics = update(model, torch.optim.Adam(model.parameters(), lr=1e-3),
                     Experience(observations, actions, log_probs, advantages, advantages), minibatch_size=128)
    assert model(torch.as_tensor(observations).float())[0][:, 3].mean().item() > before
    assert all(np.isfinite(value) for value in metrics.values())


def test_evaluate_and_record(node, tmp_path):
    torch.manual_seed(1)
    options = {"length": 3, "players": "External,External", "seed": 1}
    assert 0 <= evaluate(ActorCritic().act, "Drunkard", 4, 20, options) <= 1
    record_game(ActorCritic().act, str(tmp_path), 20, options)
    assert len(list(tmp_path.iterdir())) == 1
