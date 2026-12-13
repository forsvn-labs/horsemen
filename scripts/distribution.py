"""Build the skill archive: SKILL.md, its references, check.sh, and LICENSE. Instructions only."""
import argparse
import ast
import hashlib
import json
from pathlib import Path
import stat
import zipfile

REQUIRED = {
    "SKILL.md", "scripts/check.sh", "references/standard.md", "references/templates.md",
    "references/migrate.md", "references/design.md", "references/anatomy.md", "references/binary.md",
}
MAX_SKILL_BYTES = 2500  # SKILL.md loads in every session that uses the skill. Keep it small.


def version(root):
    source = root / "horsemen_core/__init__.py"
    for node in ast.parse(source.read_text()).body:
        if isinstance(node, ast.Assign) and any(
            isinstance(target, ast.Name) and target.id == "__version__"
            for target in node.targets
        ):
            value = ast.literal_eval(node.value)
            if isinstance(value, str) and value and all(c.isalnum() or c == '.' for c in value):
                return value
    raise ValueError("No valid literal Horsemen version")


def build_skill(root, output):
    root, output = root.resolve(), output.resolve()
    if output.is_relative_to(root):
        raise ValueError("Build outside the source tree")
    files = []
    for path in sorted((root / "horsemen").rglob("*")):
        if path.is_symlink():
            raise ValueError("Skill source must not contain symlinks")
        if any(part == "__pycache__" or part.endswith(".egg-info") for part in path.parts) or path.suffix == ".pyc":
            continue
        if path.is_file():
            if path.suffix != ".md" and str(path.relative_to(root / "horsemen")) not in {"scripts/check.sh", "LICENSE"}:
                raise ValueError("Unexpected skill resource: " + str(path.relative_to(root)))
            files.append(path)
    names = {str(path.relative_to(root / "horsemen")) for path in files}
    if not REQUIRED.issubset(names):
        raise ValueError("Missing skill resources: " + ", ".join(sorted(REQUIRED - names)))
    if (root / "horsemen/SKILL.md").stat().st_size >= MAX_SKILL_BYTES:
        raise ValueError(f"SKILL.md must be under {MAX_SKILL_BYTES} bytes")
    license_path = root / "LICENSE"
    if not license_path.is_file() or license_path.is_symlink():
        raise ValueError("A regular LICENSE file is required")
    if "LICENSE" in names:
        if (root / "horsemen/LICENSE").read_bytes() != license_path.read_bytes():
            raise ValueError("Skill and project licenses differ")
    else:
        files.append(license_path)
    release = version(root)
    # Validate everything before creating the output. Existing builds are never overwritten.
    output.mkdir(parents=True, exist_ok=False)
    archive = output / f"horsemen-skill-{release}.zip"
    manifest = []
    with zipfile.ZipFile(archive, "x", compression=zipfile.ZIP_DEFLATED) as package:
        for path in files:
            data = path.read_bytes()
            mode = 0o755 if path.stat().st_mode & 0o111 else 0o644
            name = "horsemen/LICENSE" if path == license_path else str(path.relative_to(root))
            info = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = (stat.S_IFREG | mode) << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            package.writestr(info, data)
            manifest.append({"path": name, "sha256": hashlib.sha256(data).hexdigest(), "mode": oct(mode)})
    (output / "skill-manifest.json").write_text(json.dumps({
        "version": release, "artifact": archive.name,
        "sha256": hashlib.sha256(archive.read_bytes()).hexdigest(), "files": manifest,
    }, indent=2) + "\n")
    return archive


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True, help="New directory outside the checkout")
    args = parser.parse_args()
    print(build_skill(Path(__file__).resolve().parents[1], args.output))
