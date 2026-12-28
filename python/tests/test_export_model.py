"""Tests for minrts.export_model."""

import os
import pickle
import zipfile

import pytest
from minrts.export_model import export_model, read_tensors

_PYTHON_FOLDER = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_MODEL = os.path.join(_PYTHON_FOLDER, "ppo_model.pt")


def test_tensors_have_the_shape_of_the_policy():
    shapes = {name: shape for name, (shape, _) in read_tensors(_MODEL).items()}
    assert shapes["fc1.weight"] == (64, 140)
    assert shapes["fc2.weight"] == (64, 64)
    assert shapes["policy_head.weight"] == (7, 64)


def test_exported_model_is_up_to_date(tmp_path):
    """The players of type "Trained" use the last model that has been trained."""
    script = tmp_path / "trainedModel.js"
    export_model(_MODEL, str(script))
    with open(os.path.join(os.path.dirname(_PYTHON_FOLDER), "src", "server", "trainedModel.js"), encoding="utf-8") as current:
        assert script.read_text(encoding="utf-8") == current.read()


def test_unexpected_content_is_refused(tmp_path):
    """A model is only data: it must not be able to run any code."""
    model = tmp_path / "model.pt"
    with zipfile.ZipFile(model, "w") as archive:
        archive.writestr("model/data.pkl", pickle.dumps(print, protocol=2))
    with pytest.raises(pickle.UnpicklingError):
        read_tensors(str(model))
