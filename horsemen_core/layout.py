"""Where a project keeps its documents: the `.horsemen/` folder, or its root before the move."""
from pathlib import Path

FOLDER = ".horsemen"
# Reading order: why, what now, what it does, how it is built, originals, looks, choices.
DOCUMENTS = ("VISION.md", "PROGRESS.md", "FEATURES.md", "ANATOMY.md", "BINARY.md", "DESIGN.md", "DECISIONS.md")
# GitHub, package registries and release tools read these in the root.
PUBLIC = ("README.md", "CHANGELOG.md")

# Design tools look for DESIGN.md in the root. One link serves them; the document stays in the folder.
LINKS = {"DESIGN.md": f"{FOLDER}/DESIGN.md"}


def linked(root, name):
    """True for the root link that design tools follow. It is not a second copy."""
    path = Path(root) / name
    return name in LINKS and path.is_symlink() and path.readlink().as_posix() == LINKS[name]


def _has(root, path, proposed):
    if proposed and path in proposed:
        return proposed[path] is not None
    file = root / path
    return file.is_file() and not file.is_symlink()


def in_folder(root, proposed=None):
    """True once any document lives in a real `.horsemen/` folder."""
    root = Path(root)
    return not (root / FOLDER).is_symlink() and any(_has(root, f"{FOLDER}/{n}", proposed) for n in DOCUMENTS)


def in_root(root, proposed=None):
    """True while a project still keeps its documents in the root."""
    root = Path(root)
    return not in_folder(root, proposed) and any(_has(root, name, proposed) for name in DOCUMENTS)


def place(root, name, proposed=None):
    """The root-relative path of a record. New projects use the folder."""
    return f"{FOLDER}/{name}" if name in DOCUMENTS and not in_root(root, proposed) else name


def base(name):
    """The record name of a root-relative path."""
    return name.rpartition("/")[2]
