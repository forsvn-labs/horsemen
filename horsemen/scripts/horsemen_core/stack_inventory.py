"""Low-cost, read-only coverage check for declared JavaScript dependencies.

Package manifests prove names and declarations, not that services are live.
No registries, package manager commands, installs, or lockfile writes.
"""

import json
import re
from pathlib import Path

GROUPS = ("dependencies", "devDependencies", "optionalDependencies", "peerDependencies")
FILE_LIMIT = 2_000_000
MANIFEST_LIMIT = 200
VERSION = re.compile(r"\d+\.\d+\.\d+(?:[-+][\w.+-]+)?\Z")
SPEC = re.compile(r"(?:latest|next|beta|canary|[~^<>=v*\d][0-9a-zA-Z*.^~<>=+| -]*)\Z")  # no URLs, credentials, Git refs or paths


def read_json(path, *, bun=False):
    if path.is_symlink():
        return None
    try:
        if path.stat().st_size > FILE_LIMIT:
            return None
        text = path.read_text(encoding="utf-8")
        if bun:
            # Bun's text lockfile allows trailing commas. Preserve quoted contents.
            text = re.sub(r'"(?:[^"\\]|\\.)*"|,(?=\s*[}\]])',
                          lambda m: "" if m.group() == "," else m.group(), text)
        value = json.loads(text)
    except (OSError, ValueError, RecursionError):
        return None
    return value if isinstance(value, dict) else None


def mapping(value):
    return value if isinstance(value, dict) else {}


def locked_version(name, group, declared, workspace, lock, manager):
    """Return a lock pin only when the lock ties it to this declaration."""
    if manager == "bun":
        entries = mapping(lock.get("workspaces"))
        manifest = mapping(entries.get(workspace))
        if mapping(manifest.get(group)).get(name) != declared:
            return None
        packages = mapping(lock.get("packages"))
        # A child may have its own lock entry. Otherwise use the shared package.
        entry = packages.get(f"{workspace}/{name}", packages.get(name)) if workspace else packages.get(name)
        if not isinstance(entry, list) or not entry or not isinstance(entry[0], str):
            return None
        package, sep, version = entry[0].rpartition("@")
        return version if sep and package == name and VERSION.fullmatch(version) else None
    packages = mapping(lock.get("packages"))
    manifest = mapping(packages.get(workspace))
    if mapping(manifest.get(group)).get(name) != declared:
        return None
    local = f"{workspace}/node_modules/{name}" if workspace else f"node_modules/{name}"
    version = mapping(packages.get(local, packages.get(f"node_modules/{name}"))).get("version")
    return version if isinstance(version, str) and VERSION.fullmatch(version) else None


def nearest_lock(parent, root, read_lock):
    for directory in (parent, *parent.parents):
        if directory != root and root not in directory.parents:
            break
        names = [n for n in ("bun.lock", "package-lock.json", "pnpm-lock.yaml", "yarn.lock", "bun.lockb")
                 if (directory / n).is_file()]
        # Multiple managers are ambiguous; leave their resolution to the project owner.
        if names:
            if len(names) != 1 or names[0] not in {"bun.lock", "package-lock.json"}:
                break
            file = directory / names[0]
            lock = read_lock(file)
            if lock is not None:
                relative = parent.relative_to(directory).as_posix()
                return ("" if relative == "." else relative), lock, "bun" if file.name == "bun.lock" else "npm"
            break
    return "", {}, None


def declared_inventory(root, paths):
    locks = {}

    def read_lock(file):
        if file not in locks:
            locks[file] = read_json(file, bun=file.name == "bun.lock")
        return locks[file]

    declarations, unreadable = set(), []
    manifests = sorted({path for path in paths if Path(path).name == "package.json"})
    for path in manifests[:MANIFEST_LIMIT]:
        file = root / path
        # A symlinked workspace cannot expand the read scope.
        try:
            inside = root in file.resolve().parents
        except (OSError, RuntimeError):
            inside = False
        if not inside:
            unreadable.append(path)
            continue
        manifest = read_json(file)
        if manifest is None:
            unreadable.append(path)
            continue
        workspace, lock, manager = nearest_lock(file.parent, root, read_lock)
        for group in GROUPS:
            for name, spec in mapping(manifest.get(group)).items():
                if not isinstance(spec, str):
                    continue
                locked = locked_version(name, group, spec, workspace, lock, manager) if manager else None
                declarations.add((path, name, spec if SPEC.fullmatch(spec) else "", locked or ""))
    return sorted(declarations), unreadable, max(0, len(manifests) - MANIFEST_LIMIT)


def audit(root, stack, manifests):
    """Yield bounded, actionable warning diagnostics for the full check."""
    declarations, unreadable, overflow = declared_inventory(root, manifests)
    if unreadable or overflow:
        yield ("stack-inventory-unchecked", "Manually review package manifests not parsed: "
               + ", ".join(unreadable[:8] + ([f"{overflow} beyond scan limit"] if overflow else []))
               + (f" and {len(unreadable) - 8} more." if len(unreadable) > 8 else "."))
    if not declarations:
        return
    # Code fences are examples, not inventory facts.
    stack = re.sub(r"(?ms)^ {0,3}(`{3,}|~{3,})[^\n]*\n.*?^ {0,3}\1[ \t]*$", "", stack)
    match = re.search(r"(?mi)^###[ \t]+Direct dependencies[ \t]*$", stack)
    if match is None:
        yield ("stack-inventory-missing", f"Add `### Direct dependencies` under `## Tech stack`: "
               f"{len(declarations)} declarations found across {len({d[0] for d in declarations})} JavaScript manifest(s).")
        return
    content = re.split(r"(?m)^###\s+", stack[match.end():], maxsplit=1)[0]
    rows = {}
    inherited = []
    for line in content.splitlines():
        heading = re.match(r"^#{4,6}[ \t]+", line)
        evidence = re.match(r"^\s*Evidence:[ \t]*", line, flags=re.I)
        linked_label = re.fullmatch(r"\s*\*\*\[[^\]]+\]\([^()\s]+\)\*\*\s*", line)
        if heading or evidence or linked_label:
            # Scope an explicit manifest source to its subsection/table.
            spans = re.findall(r"`([^`\n]+)`|\]\(([^()\s]+)\)", line)
            sources = [value.removeprefix("./") for pair in spans for value in pair
                       if value == "package.json" or value.endswith("/package.json")]
            if heading or sources:
                inherited = sources
        if not line.lstrip().startswith("|"):
            continue
        tokens = [value.replace(r"\|", "|") for value in re.findall(r"`([^`\n]+)`", line)]
        if tokens:
            rows.setdefault(tokens[0], []).append(tokens[1:] + inherited)

    def covered(path, name, spec, version):
        for tokens in rows.get(name, ()):
            if path not in tokens:
                continue
            remaining = list(tokens)
            remaining.remove(path)
            for expected in (value for value in (spec, version) if value):
                if expected not in remaining:
                    break
                remaining.remove(expected)
            else:
                return True
        return False

    missing = [(path, name) for path, name, spec, version in declarations if not covered(path, name, spec, version)]
    if missing:
        first = ", ".join(f"`{name}` (`{path}`)" for path, name in missing[:10])
        tail = f", and {len(missing) - 10} more" if len(missing) > 10 else ""
        yield ("stack-inventory-incomplete", f"{len(missing)}/{len(declarations)} direct declarations lack a complete row "
               f"(name, declaration, resolved pin when supported, manifest): {first}{tail}.")
