"""The modules of the game (see docs/MODULES.md), as seen from Python."""

import os
import shutil

from . import REPOSITORY

MODULES = os.path.join(REPOSITORY, "modules")


def get_training_folder(module: str, name: str, modules: str = MODULES) -> str:
    """The folder with the results of a training, next to everything else about its module."""
    return os.path.join(modules, module, "trainings", name)


def copy_modules(source: str, target: str) -> None:
    """Copy the rules and the models of all the modules, so that whoever edits them does not
    disturb the training."""
    for folder in os.scandir(source):
        for name in ("module.js", "model.js"):
            if os.path.exists(os.path.join(folder.path, name)):
                os.makedirs(os.path.join(target, folder.name), exist_ok=True)
                shutil.copyfile(os.path.join(folder.path, name), os.path.join(target, folder.name, name))
