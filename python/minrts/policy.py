"""
Policy network for MIN-RTS RL agent.
Shared per-unit policy: 140 input features → 7 action probabilities.
"""

import torch
import torch.nn as nn
import torch.nn.functional as F


class PolicyNetwork(nn.Module):
    """Simple MLP policy: Input(140) → 64 → 64 → 7 (action probs)."""

    def __init__(self, input_size=140, hidden_size=64, num_actions=7):
        super().__init__()
        self.fc1 = nn.Linear(input_size, hidden_size)
        self.fc2 = nn.Linear(hidden_size, hidden_size)
        self.fc3 = nn.Linear(hidden_size, num_actions)

    def forward(self, x):
        """Returns action log-probabilities."""
        x = F.relu(self.fc1(x))
        x = F.relu(self.fc2(x))
        return F.log_softmax(self.fc3(x), dim=-1)

    def get_action(self, obs, deterministic=False):
        """Given a single observation tensor (140,), return (action, log_prob).

        Args:
            obs: tensor of shape (140,)
            deterministic: if True, use argmax instead of sampling
        Returns:
            action: int (0-6)
            log_prob: scalar tensor
        """
        with torch.no_grad() if deterministic else torch.enable_grad():
            log_probs = self.forward(obs.unsqueeze(0)).squeeze(0)
            if deterministic:
                action = log_probs.argmax().item()
            else:
                dist = torch.distributions.Categorical(logits=log_probs)
                action = dist.sample().item()
            return action, log_probs[action]

    def get_actions_batch(self, obs_batch, deterministic=False):
        """Given a batch of observations (N, 140), return actions and log_probs.

        Returns:
            actions: list of ints
            log_probs: tensor of shape (N,)
        """
        log_probs_all = self.forward(obs_batch)
        if deterministic:
            actions = log_probs_all.argmax(dim=1).tolist()
        else:
            dist = torch.distributions.Categorical(logits=log_probs_all)
            action_tensor = dist.sample()
            actions = action_tensor.tolist()
        selected_log_probs = log_probs_all[range(len(actions)), actions]
        return actions, selected_log_probs
