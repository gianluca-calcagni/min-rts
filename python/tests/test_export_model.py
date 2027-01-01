"""Tests for minrts.export_model."""

import os
import pickle
import re
import zipfile

import pytest

from minrts import REPOSITORY
from minrts.export_model import export_model, read_tensors

_MODULES = os.path.join(REPOSITORY, "modules")
_MODEL = os.path.join(_MODULES, "standard", "ppo_model.pt")


def test_tensors_have_the_shape_of_the_policy():
    shapes = {name: shape for name, (shape, _) in read_tensors(_MODEL).items()}
    assert shapes["fc1.weight"] == (128, 140)
    assert shapes["fc2.weight"] == (128, 128)
    assert shapes["policy_head.weight"] == (7, 128)


@pytest.mark.parametrize("name", [folder.name for folder in os.scandir(_MODULES)
                                  if os.path.exists(os.path.join(folder.path, "ppo_model.pt"))])
def test_exported_model_is_up_to_date(tmp_path, name):
    """The players of type "Trained" use the model of their module."""
    script = tmp_path / name / "model.js"
    script.parent.mkdir()
    export_model(os.path.join(_MODULES, name, "ppo_model.pt"), str(script))
    with open(os.path.join(_MODULES, name, "model.js"), encoding="utf-8") as current:
        assert script.read_text(encoding="utf-8") == current.read()


def test_the_pages_know_all_the_modules():
    """The programs look into the folder, while the pages read a list: they must agree."""
    with open(os.path.join(_MODULES, "modules.js"), encoding="utf-8") as file:
        listed = re.findall(r'"([\w-]+)"', file.read().split("moduleNames =")[1])
    assert sorted(listed) == sorted(folder.name for folder in os.scandir(_MODULES) if folder.is_dir())


def test_unexpected_content_is_refused(tmp_path):
    """A model is only data: it must not be able to run any code."""
    model = tmp_path / "model.pt"
    with zipfile.ZipFile(model, "w") as archive:
        archive.writestr("model/data.pkl", pickle.dumps(print, protocol=2))
    with pytest.raises(pickle.UnpicklingError):
        read_tensors(str(model))
