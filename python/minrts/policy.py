"""
The neural network of the players: what a unit knows → what it does.
All the units share the same network, whoever their owner is.
"""

import torch
import torch.nn as nn
import torch.nn.functional as F


class ActorCritic(nn.Module):
    """Input(140, or more if the units have some properties) → 128 → 128 → [policy(7), value(1)]. The value is useful during the training only."""

    def __init__(self, input_size: int = 140, hidden_size: int = 128, num_actions: int = 7):
        super().__init__()
        self.fc1 = nn.Linear(input_size, hidden_size)
        self.fc2 = nn.Linear(hidden_size, hidden_size)
        self.policy_head = nn.Linear(hidden_size, num_actions)
        self.value_head = nn.Linear(hidden_size, 1)

    @classmethod
    def load(cls, model_file: str) -> "ActorCritic":
        """Read a model from a file .pt, whatever the size of its hidden layers is."""
        tensors = torch.load(model_file, map_location="cpu", weights_only=True)
        hidden_size, input_size = tensors["fc1.weight"].shape
        model = cls(input_size, hidden_size)
        model.load_state_dict(tensors)
        return model

    def forward(self, observations: torch.Tensor):
        """Many observations at once. Returns the logarithms of the probabilities, and the values."""
        x = F.relu(self.fc1(observations))
        x = F.relu(self.fc2(x))
        return F.log_softmax(self.policy_head(x), dim=-1), self.value_head(x).squeeze(-1)

    @torch.no_grad()
    def act(self, observations, deterministic: bool = False):
        """Choose one action for each observation (an array of numbers).
        Returns three arrays: actions, logarithms of their probabilities, and values."""
        # A model that has never seen the properties of a module ignores them: they are the last numbers
        observations = torch.as_tensor(observations, dtype=torch.float32)[..., :self.fc1.in_features]
        log_probs, values = self.forward(observations)
        if deterministic:
            actions = log_probs.argmax(dim=-1)
        else:
            actions = torch.multinomial(log_probs.exp(), 1).squeeze(-1)
        chosen_log_probs = log_probs.gather(-1, actions.unsqueeze(-1)).squeeze(-1)
        return actions.numpy(), chosen_log_probs.numpy(), values.numpy()
