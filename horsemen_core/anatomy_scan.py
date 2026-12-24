"""Offline v3 tool inventory and ANATOMY coverage. Never execute a manifest."""
from collections import defaultdict
import ast
import json
import os
from pathlib import Path
import posixpath
import re
import shlex
from urllib.parse import unquote, urlsplit

from . import yaml_subset
from .git_read import git_read
from .layout import place


_DEPS = ("dependencies", "devDependencies", "peerDependencies", "optionalDependencies")
_MANAGERS = {"npm", "pnpm", "yarn", "bun", "pip", "poetry", "uv", "cargo", "pdm"}
_RUNTIMES = {"python", "node", "bun", "deno", "go", "rust", "ruby"}
_ALIASES = {
    "tsc": "npm:typescript", "tsserver": "npm:typescript",
    "playwright": "npm:@playwright/test", "npx": "manager:npm", "bunx": "manager:bun",
    "python3": "runtime:python", "pip3": "manager:pip", "rustc": "runtime:rust", "uvx": "manager:uv",
    "wrangler": "npm:wrangler", "eslint": "npm:eslint", "prettier": "npm:prettier",
    "pytest": "pypi:pytest", "ruff": "pypi:ruff", "ts-node": "npm:ts-node",
}
_BUILTINS = set("cd echo exit return export printf set if fi for while done else case esac in local "
                "true false test read trap unset shift break continue then function eval source pwd "
                "elif declare readonly wait . : pushd popd do".split())
_BINARIES = set("git gh docker docker-compose bash sh zsh curl wget jq make cmake brew apt apt-get "
                "apk terraform kubectl aws gcloud rsync ssh tar unzip zip".split())
_HOSTS = {"wrangler.toml": "cloudflare-workers", "wrangler.json": "cloudflare-workers",
          "wrangler.jsonc": "cloudflare-workers", "vercel.json": "vercel", "netlify.toml": "netlify",
          "railway.json": "railway", "railway.toml": "railway", "fly.toml": "fly",
          "render.yaml": "render", "render.yml": "render", "firebase.json": "firebase",
          "app.yaml": "google-app-engine", "amplify.yml": "aws-amplify"}
_BINDINGS = {"kv_namespaces": "kv", "d1_databases": "d1", "r2_buckets": "r2",
             "durable_objects": "durable-objects", "queues": "queues", "ai": "ai",
             "vectorize": "vectorize", "hyperdrive": "hyperdrive", "workflows": "workflows",
             "browser": "browser-rendering", "analytics_engine_datasets": "analytics-engine",
             "services": "workers", "images": "images", "ratelimits": "rate-limiting",
             "assets": "assets", "email": "email", "send_email": "email", "mtls_certificates": "mtls"}
_PROVIDERS = set("AWS AZURE GITHUB GOOGLE GCP STRIPE SLACK SENTRY VERCEL RAILWAY NETLIFY CLOUDFLARE "
                 "OPENAI ANTHROPIC SUPABASE RESEND TWILIO POSTHOG FLY LINEAR FIREBASE FIGMA NOTION "
                 "GITLAB DISCORD DROPBOX CLERK AUTH0 UPSTASH DATADOG NEON SHOPIFY PAYPAL".split())
_NPM = re.compile(r"(@[\w.-]+/[\w.-]+|[\w.-]+)(?:@(.+))?")
_LINK = re.compile(r"\[[^]]*\]\(<?([^)>]+)>?\)")
_ID = re.compile(r"[a-z][a-z0-9-]*:[\w@./+:-]+")
_PY_LOCKS = {"uv.lock": "uv", "poetry.lock": "poetry", "Pipfile.lock": "pipenv",
             "pdm.lock": "pdm", "pylock.toml": "pip"}
_JS_LOCKS = {"bun.lock": "bun", "package-lock.json": "npm", "npm-shrinkwrap.json": "npm",
             "pnpm-lock.yaml": "pnpm", "yarn.lock": "yarn"}
_JS_SOURCE = {".js", ".ts", ".tsx", ".jsx", ".mjs", ".cjs", ".mts", ".cts", ".vue", ".svelte"}
_IMPORT = re.compile(r"""(?:\bfrom\s+|\b(?:import|require)\s*(?:\(\s*)?)['"](@?[\w.-]+(?:/[\w.-]+)*)['"]""")


def _files(root):
    """Read working copies, including staged additions and non-ignored new files."""
    if (root / ".git").exists():
        names = git_read(root, "ls-files", "-z", "--cached", "--others", "--exclude-standard")
        if names is None:
            raise OSError("Cannot enumerate Git files")
        for name in sorted(set(names.split("\0")) - {""}):
            path = root / name
            if not path.is_relative_to(root) or ".." in path.parts or path.is_symlink():
                continue
            parent = path.parent
            while parent != root:
                if parent.is_symlink() or (parent / ".git").exists():
                    break
                parent = parent.parent
            else:
                if path.is_file():
                    yield name
    else:
        # Also support an unpacked project or a plain fixture directory.
        for folder, children, files in os.walk(root):
            base = Path(folder)
            children[:] = sorted(d for d in children if d not in {".git", "node_modules", ".venv"}
                                 and not (base / d / ".git").exists())
            for name in sorted(files):
                file = base / name
                if not file.is_symlink() and file.is_file():
                    yield file.relative_to(root).as_posix()


def _json(text, comments=False):
    """Remove JSONC comments without changing line numbers or URL strings."""
    if comments:
        string = r'"(?:[^"\\]|\\.)*"'
        text = re.sub(string + r"|//[^\n]*|/\*.*?\*/",
                      lambda m: m[0] if m[0][0] == '"' else " " + "\n" * m[0].count("\n"),
                      text, flags=re.S)
        text = re.sub(string + r"|,(?=\s*[}\]])", lambda m: "" if m[0] == "," else m[0], text)
    data = json.loads(text)
    if not isinstance(data, dict):
        raise ValueError
    # Object insertion order is source order, including nested objects.
    keys = iter(re.finditer(r'"(?:[^"\\]|\\.)*"(?=\s*:)', text))
    lines = {}
    number, start = 1, 0

    def visit(value):
        nonlocal number, start
        if isinstance(value, list):
            for item in value:
                visit(item)
        if isinstance(value, dict):
            for key, item in value.items():
                match = next(keys, None)
                if not match or key != json.loads(match[0]):
                    raise ValueError
                number += text.count("\n", start, match.start())
                start = match.start()
                lines[id(value), key] = number
                visit(item)

    visit(data)
    return data, lambda obj, key: lines.get((id(obj), key), 1)


def _pypi(name):
    return "pypi:" + re.sub(r"[-_.]+", "-", name).lower()


def _npm_spec(name, version):
    if version.startswith("npm:"):
        match = _NPM.fullmatch(version[4:])
        if not match:
            raise ValueError
        name, version = match.groups()
    if not _NPM.fullmatch(name):
        raise ValueError
    return "npm:" + name.lower(), version


def _key_lines(text):
    """Locate successive declarations in a line-oriented lockfile."""
    by_key = defaultdict(list)
    for n, row in enumerate(text.splitlines(), 1):
        key = re.match(r"""^\s*['"]?(.+?)['"]?:($|\s)""", row)
        if key:
            by_key[key[1]].append(n)
    return by_key


def _yaml(text):
    # Preserve line numbering while treating inline matrices and triggers as
    # scalars. The shared reader handles nesting, block strings and comments.
    text = re.sub(r"(?m)(:[ \t]*\n[ \t]*\[)(?:[^\[\]]*\n)[ \t]*\][ \t]*$",
                  lambda m: ": []" + "\n" * m[0].count("\n"), text)
    text = re.sub(r"(?m)(:[ \t]+)(\[[^\n]*\]|\{[^\n]*\})[ \t]*(?:#.*)?$",
                  lambda m: m[1] + json.dumps(m[2]), text)
    data = yaml_subset.parse(re.sub(r"(?m)^---\s*$", "", text))
    if not isinstance(data, dict):
        raise ValueError
    return data


# Python 3.10 has no tomllib. Use the same declarative TOML subset on all
# versions: dotted tables, table arrays, scalar values, lists and inline maps.
_TOML_TOKEN = re.compile(
    r'''"""[\s\S]*?"""|''' + r"'''[\s\S]*?'''|" +
    r'''"(?:\\.|[^"\\\n])*"|'[^'\n]*'|#[^\n]*|[ \t\r]+|[\n=,\[\]{}]|[^\s,"'#=\[\]{}]+|.'''
)


class _TomlArray(list):
    """Keep the token position of each item, including repeated and escaped strings."""
    def __init__(self):
        super().__init__()
        self.lines = []


def _toml(text):
    def tokens():
        n = 1
        for match in _TOML_TOKEN.finditer(text):
            word = match[0]
            if word[0] not in " \t\r#":
                yield word, n
            n += word.count("\n")
        yield "", n

    stream = tokens()
    token, line = next(stream)

    def take(expected=None):
        nonlocal token, line
        if not token or (expected and token != expected):
            raise ValueError(f"line {line}")
        value = token
        token, line = next(stream)
        return value

    def string(raw):
        if raw.startswith(("'''", '"""')):
            return raw[3:-3]
        if raw.startswith('"'):
            return json.loads(raw)
        if raw.startswith("'"):
            return raw[1:-1]
        return raw

    def key():
        raw = take()
        while raw.endswith(".") or token.startswith("."):
            raw += take()
        if not re.fullmatch(r"""(?:[\w-]+|"[^"]*"|'[^']*')(?:\.(?:[\w-]+|"[^"]*"|'[^']*'))*""", raw):
            raise ValueError(f"line {line}")
        return tuple(string(k) for k in re.findall(r"""[\w-]+|"[^"]*"|'[^']*'""", raw))

    def value():
        if token not in ("[", "{"):
            raw = take()
            if not raw.startswith(("'", '"')) and not re.fullmatch(r"true|false|[+-]?\d[\w.:+-]*", raw):
                raise ValueError(f"line {line}")
            return string(raw)
        end = "]" if take() == "[" else "}"
        result = _TomlArray() if end == "]" else {}
        while True:
            while token == "\n":
                take()
            if token == end:
                break
            if end == "]":
                result.lines.append(line)
                result.append(value())
            else:
                field = ".".join(key())
                take("=")
                result[field] = value()
            while token == "\n":
                take()
            if token != end:
                take(",")
        take(end)
        return result

    table = ()
    fields = set()
    while token:
        if token == "\n":
            take()
            continue
        start = line
        if token == "[":
            take()
            repeated = token == "["
            if repeated:
                take()
            table = key()
            take("]")
            if repeated:
                take("]")
                fields = {field for field in fields if field[:len(table)] != table}
            yield table, "", None, start
        else:
            parts = key()
            if table + parts in fields:
                raise ValueError(f"line {start}")
            fields.add(table + parts)
            take("=")
            yield table + parts[:-1], parts[-1], value(), start
        if token:
            take("\n")


def _finding(root, path, line, code, message, fix, severity="error"):
    return dict(repo=root.name, path=path, line=line, code=code, severity=severity,
                message=message, fix=fix)


class _Inventory:
    def __init__(self, root):
        self.root = root
        self.tools = defaultdict(list)
        self.locked = defaultdict(list)
        self.catalogs = {}
        self.inventories = set()
        self.errors = []

    def add(self, tool, line=1, version="", token=None, *, ambiguous=False, locked=False):
        if not _ID.fullmatch(tool):
            raise ValueError
        version = str(version or "")
        if "://" in version or "@" in version:
            version = ""
        source = dict(path=self.path, line=line, version=version, token=token or tool.split(":", 1)[1])
        if ambiguous:
            source["ambiguous"] = True
        sources = (self.locked if locked else self.tools)[tool]
        if source not in sources:
            sources.append(source)

    def resolve(self, sources):
        """Promote locked dependencies used by code or a shell command."""
        uses = []
        for name in sources:
            self.path = name
            uses.extend((name, tool, line) for tool, line in self.imports(self.root / name))
        known = self.tools.keys() | self.locked.keys()
        for tool in list(self.tools):
            if tool.startswith("cli:"):
                name = tool[4:]
                for package in ("npm:" + name, _pypi(name), "cargo:" + name):
                    if package in known:
                        for src in self.tools.pop(tool):
                            src.pop("ambiguous", None)
                            self.tools[package].append(src)
                        break
        for name, tool, line in uses:
            self.path = name
            if tool in known:
                self.add(tool, line)
        for tool, entries in self.tools.items():
            for src in entries.copy():
                if src["version"].startswith("catalog:"):
                    catalog = src["version"].split(":", 1)[1]
                    for parent in Path(src["path"]).parents:
                        key = parent, catalog, tool
                        if key in self.catalogs:
                            self.path, line, version = self.catalogs[key]
                            self.add(tool, line, version)
                            break
        for tool, entries in self.locked.items():
            direct = [Path(s["path"]) for s in self.tools.get(tool, [])]
            for src in entries:
                base = Path(src["path"]).parent
                if not any(path.is_relative_to(base) for path in direct):
                    self.inventories.add(src["path"])
                elif src not in self.tools[tool]:
                    self.tools[tool].append(src)
        for entries in self.tools.values():
            entries.sort(key=lambda src: (src["path"], src["line"]))

    def imports(self, path):
        try:
            text = path.read_text(encoding="utf-8-sig")
            script = "scripts" in Path(self.path).parts
            if text.startswith("#!"):
                self.command(text.splitlines()[0][2:].replace("/usr/bin/env ", ""), 1)
            if path.suffix == ".py":
                for node in ast.walk(ast.parse(text)):
                    if isinstance(node, ast.Import):
                        for alias in node.names:
                            yield _pypi(alias.name.split(".")[0]), node.lineno
                    elif isinstance(node, ast.ImportFrom) and not node.level and node.module:
                        yield _pypi(node.module.split(".")[0]), node.lineno
                    elif (script and isinstance(node, ast.Call) and node.args
                          and isinstance(node.func, ast.Attribute) and isinstance(node.func.value, ast.Name)
                          and node.func.value.id == "subprocess"
                          and node.func.attr in {"run", "Popen", "call", "check_call", "check_output"}):
                        args = node.args[0]
                        if isinstance(args, (ast.List, ast.Tuple)):
                            words = []
                            for arg in args.elts:
                                if not isinstance(arg, ast.Constant) or not isinstance(arg.value, str):
                                    break
                                words.append(arg.value)
                            if words:
                                self.executable(words[0], words[1:], node.lineno)
                return
        except (SyntaxError, OSError, UnicodeError, RecursionError, ValueError):
            return
        for n, row in enumerate(text.splitlines(), 1):
            if row.lstrip().startswith(("//", "*", "/*")):
                continue
            if path.suffix in _JS_SOURCE:
                if script:
                    for cmd in re.findall(r"""\b(?:spawn|execFile|exec)(?:Sync)?\(\s*['"]([^'"]+)['"]""", row):
                        self.command(cmd, n)
                for name in _IMPORT.findall(row):
                    count = 2 if name.startswith("@") else 1
                    yield "npm:" + "/".join(name.split("/")[:count]).lower(), n
            elif path.suffix == ".rs":
                for name in re.findall(r"\b(?:use|extern crate)\s+(\w+)", row):
                    yield "cargo:" + name.replace("_", "-"), n
            elif path.suffix == ".go":
                for name in re.findall(r'^\s*(?:import\s+)?(?:\w+\s+)?"([^"]+)"', row):
                    while "/" in name:
                        yield "go:" + name, n
                        name = name.rsplit("/", 1)[0]

    def command(self, command, line, functions=()):
        # Mask embedded programs and shell redirections, retaining their line count.
        command = re.sub(r"""(?m)<<-?\s*['"]?(\w+)['"]?[^\n]*\n[\s\S]*?^[ \t]*\1[ \t]*$""",
                         lambda m: "\n" * m[0].count("\n"), command)
        command = re.sub(r'''(?m)#[^\n]*|'[^']*'|"(?:[^"\\]|\\.)*"''',
                         lambda m: "\n" * m[0].count("\n") + "#" if "\n" in m[0] else m[0], command)
        command = re.sub(r"\d?>&\d+|\$\{\{.*?}}", "", command)
        for n, part in enumerate(command.splitlines(), line):
            try:
                lexer = shlex.shlex(part, posix=True, punctuation_chars=";&|")
                lexer.whitespace_split = True
                tokens = list(lexer)
            except ValueError:
                continue
            words = []
            for token in tokens + [";"]:
                if token in {";", "&&", "&", "|", "||"}:
                    if words and words[0] not in functions:
                        self.executable(words[0].lstrip("@"), words[1:], n)
                    words = []
                elif words or ("=" not in token and token not in {"env", "sudo", "then", "do", "exec", "if"}):
                    words.append(token)

    def executable(self, name, args, line, args_line=None):
        name = name.rsplit("/", 1)[-1]
        if not re.fullmatch(r"[a-zA-Z_][\w.+-]*", name) or name in _BUILTINS:
            return
        if name in _RUNTIMES:
            self.add("runtime:" + name, line)
        if name in _MANAGERS:
            self.add("manager:" + name, line)
        if name in _ALIASES:
            self.add(_ALIASES[name], line, token=name)
        elif name not in _MANAGERS | _RUNTIMES:
            self.add("cli:" + name, line, ambiguous=name not in _BINARIES)
        if name in {"python", "python3"} and args[:1] == ["-m"] and len(args) > 1:
            if args[1] not in {"unittest", "venv", "http.server", "compileall"}:
                self.executable(args[1], args[2:], line)
            return
        if name == "uv" and args[:1] == ["pip"]:
            args = args[1:]
        runner = name in {"npx", "bunx", "uvx"}
        if not runner:
            if not args or args[0] not in {"install", "add", "i", "dlx", "exec", "x"}:
                return
            runner = args[0] in {"dlx", "exec", "x"}
            args = args[1:]
        line = args_line or line
        options = iter(args)
        for arg in options:
            if arg.startswith("-"):
                # An option's operand can be a credential, URL or config path.
                if "=" not in arg and arg not in {
                    "--", "-y", "--yes", "-g", "--global", "-D", "--save-dev", "--save",
                    "--quiet", "-q", "--no-cache", "--no-install", "--user", "--system",
                    "--break-system-packages", "--no-cache-dir", "--no-audit", "--no-fund",
                }:
                    next(options, None)
                continue
            if name in {"npm", "pnpm", "yarn", "bun", "npx", "bunx"}:
                match = _NPM.fullmatch(arg)
                if match and not arg.startswith("."):
                    tool = _ALIASES.get(match[1], "npm:" + match[1].lower())
                    self.add(tool, line, match[2], match[1])
            elif name in {"pip", "pip3", "uv", "uvx"} and re.fullmatch(r"[\w.+=<>!~,\[\]-]+", arg):
                self.requirement(arg, line)
            elif re.fullmatch(r"[\w.+-]+", arg):
                if name == "cargo":
                    self.add("cargo:" + arg, line)
                elif name in {"brew", "apt", "apt-get", "apk"}:
                    self.add("cli:" + arg, line)
            if runner:
                break

    def package(self, data, line):
        for key in _DEPS:
            for name, version in data.get(key, {}).items():
                tool, version = _npm_spec(name, version)
                self.add(tool, line(data[key], name), version, name)
        for name, version in data.get("engines", {}).items():
            kind = "manager:" if name in _MANAGERS and name != "bun" else "runtime:"
            self.add(kind + name, line(data["engines"], name), version)
        if "packageManager" in data:
            name, _, version = data["packageManager"].partition("@")
            self.add("manager:" + name, line(data, "packageManager"), version)
        for key, command in data.get("scripts", {}).items():
            self.command(command, line(data["scripts"], key))

    def js_lock(self, manager, text):
        self.add("manager:" + manager)
        if manager == "yarn":
            self.yarn(text)
            return
        if manager == "pnpm":
            self.pnpm(text)
            return
        data, line = _json(text, manager == "bun")
        if not data.keys() & {"workspaces", "packages", "dependencies", "lockfileVersion"}:
            raise ValueError
        if manager == "bun":
            for workspace in data.get("workspaces", {}).values():
                self.package(workspace, line)
            for name, values in data.get("packages", {}).items():
                match = _NPM.fullmatch(values[0]) if values else None
                if not match:
                    raise ValueError
                if not (match[2] or "").startswith("workspace:"):
                    self.add("npm:" + match[1].lower(), line(data["packages"], name), match[2], locked=True)
        elif "packages" in data:
            for key, package in data["packages"].items():
                if "node_modules/" not in key:
                    self.package(package, line)
                elif not package.get("link"):
                    name = package.get("name", key.rsplit("node_modules/", 1)[1])
                    self.add("npm:" + name.lower(), line(data["packages"], key),
                             package.get("version"), locked=True)
        else:
            # npm v1 has no root declarations; package.json supplies direct IDs.
            def dependencies(items):
                for name, entry in items.items():
                    tool, version = _npm_spec(name, entry.get("version", ""))
                    self.add(tool, line(items, name), version, locked=True)
                    dependencies(entry.get("dependencies", {}))
            dependencies(data.get("dependencies", {}))

    def pnpm(self, text):
        # Resolution hashes and inline peer metadata are not root declarations.
        data = yaml_subset.parse(re.sub(r"(?m)(:\s*)\{[^\n]*\}\s*$", r"\1{}", text))
        if not data.keys() & {"importers", "packages", "lockfileVersion", *_DEPS}:
            raise ValueError
        lines = _key_lines(text)
        for importer in data.get("importers", {"": data}).values():
            for group in _DEPS:
                for alias, spec in importer.get(group, {}).items():
                    if isinstance(spec, dict):
                        spec = spec.get("specifier", spec.get("version", ""))
                    tool, version = _npm_spec(alias, str(spec))
                    self.add(tool, lines[alias].pop(0), version, alias)
        for key in data.get("packages", {}):
            spec = key.lstrip("/").split("(")[0]
            match = _NPM.fullmatch(spec)
            if not match and "/" in spec:
                match = _NPM.fullmatch("@".join(spec.rsplit("/", 1)))
            if not match:
                raise ValueError
            self.add("npm:" + match[1].lower(), lines[key][0], match[2], locked=True)

    def pnpm_workspace(self, text):
        self.add("manager:pnpm")
        data = _yaml(text)
        numbers = _key_lines(text)
        catalogs = {"": data.get("catalog", {}), **data.get("catalogs", {})}
        for group, entries in catalogs.items():
            for name, version in entries.items():
                tool = "npm:" + name.lower()
                self.catalogs[Path(self.path).parent, group, tool] = self.path, numbers[name].pop(0), str(version)

    def yarn(self, text):
        package = None
        found = False
        group = ""
        for n, row in enumerate(text.splitlines(), 1):
            if row and not row[0].isspace() and not row.startswith("#"):
                package = _NPM.fullmatch(row.split(", ", 1)[0].rstrip(":").strip('"'))
                start = n
                group = ""
            elif package and package[2]:
                if "workspace:" in package[2]:
                    if re.match(r"^  \S", row):
                        group = row.strip().rstrip(":")
                    elif group in _DEPS and row.strip():
                        name, _, spec = row.strip().partition(": ")
                        name = name.strip('"')
                        spec = spec.strip('"')
                        if spec.startswith("npm:") and "@" not in spec:
                            spec = spec[4:]
                        tool, version = _npm_spec(name, spec)
                        self.add(tool, n, version, name)
                match = re.match(r'^\s+version:?\s+"?([^"\s]+)', row)
                if match:
                    found = True
                    if "workspace:" not in package[2]:
                        spec = package[2] if "@" in package[2] else ""
                        tool, _ = _npm_spec(package[1], spec)
                        self.add(tool, start, match[1], locked=True)
        if not found and "yarn lockfile" not in text:
            raise ValueError

    def requirement(self, spec, n):
        match = re.match(r"([\w.-]+)(?:\[[^]]+\])?\s*([^;#\s]*)", spec.strip())
        if not match:
            raise ValueError(f"line {n}")
        self.add(_pypi(match[1]), n, match[2], match[1])

    def python(self, name, text):
        self.add("runtime:python")
        if name.startswith("requirements"):
            self.add("manager:pip")
            for n, row in enumerate(text.splitlines(), 1):
                spec = row.strip()
                if not spec or spec.startswith(("#", "-")):
                    continue
                if "://" in spec and " @ " not in spec:
                    if "#egg=" not in spec:
                        raise ValueError(f"line {n}")
                    spec = spec.split("#egg=")[1]
                self.requirement(spec, n)
            return
        for table, key, value, n in _toml(text):
            if not key:
                continue
            if table == ("project",) and key == "requires-python":
                self.add("runtime:python", n, value)
            elif ((table, key) in {(("project",), "dependencies"), (("build-system",), "requires"),
                                   (("tool", "uv"), "dev-dependencies")}
                  or table in {("project", "optional-dependencies"), ("dependency-groups",),
                               ("tool", "pdm", "dev-dependencies")}):
                if not isinstance(value, _TomlArray):
                    raise ValueError(f"line {n}")
                for spec, line in zip(value, value.lines):
                    if isinstance(spec, dict) and "include-group" in spec:
                        continue
                    self.requirement(spec, line)
            elif (table[:2] == ("tool", "poetry") and table[-1] in {"dependencies", "dev-dependencies"}
                  or table in {("packages",), ("dev-packages",)}):
                version = value.get("version", "") if isinstance(value, dict) else value
                self.add("runtime:python" if key == "python" else _pypi(key), n, version, key)

    def cargo(self, text):
        self.add("runtime:rust")
        self.add("manager:cargo")
        groups = {"dependencies", "build-dependencies", "dev-dependencies"}
        tables = {}
        for table, key, value, n in _toml(text):
            if key == "rust-version":
                self.add("runtime:rust", n, value)
            elif table and table[-1] in groups and key:
                dep = value if isinstance(value, dict) else {"version": value}
                self.add("cargo:" + dep.get("package", key), n, dep.get("version"), key)
            elif len(table) > 1 and table[-2] in groups:
                if not key:
                    tables[table] = {"line": n}
                else:
                    tables[table][key] = value
        for table, dep in tables.items():
            self.add("cargo:" + dep.get("package", table[-1]), dep["line"], dep.get("version"), table[-1])

    def language_lock(self, name, text):
        rust = name == "Cargo.lock"
        self.add("runtime:rust" if rust else "runtime:python")
        self.add("manager:" + ("cargo" if rust else _PY_LOCKS[name]))
        if name == "Pipfile.lock":
            data, line = _json(text)
            for group in ("default", "develop"):
                for key, package in data.get(group, {}).items():
                    self.add(_pypi(key), line(data[group], key), package.get("version"), key, locked=True)
            return
        packages = []
        for table, key, value, n in _toml(text):
            if table in {("package",), ("packages",)}:
                if not key:
                    packages.append({})
                else:
                    packages[-1][key] = value
                    if key == "name":
                        packages[-1]["line"] = n
            elif key == "requires-python":
                self.add("runtime:python", n, value)
        for entry in packages:
            key = entry["name"]
            source = entry.get("source")
            if isinstance(source, dict) and source.keys() & {"editable", "virtual"}:
                for dep in entry.get("dependencies", []):
                    self.add(_pypi(dep["name"]), entry["line"])
            else:
                self.add("cargo:" + key if rust else _pypi(key), entry["line"],
                         entry.get("version"), key, locked=True)

    def go(self, text, lock):
        self.add("runtime:go")
        block = ""
        for n, row in enumerate(text.splitlines(), 1):
            code, _, comment = row.partition("//")
            words = code.split()
            if not words:
                continue
            if lock:
                if len(words) < 3:
                    raise ValueError(f"line {n}")
                self.add("go:" + words[0], n, words[1].removesuffix("/go.mod"), locked=True)
                continue
            if words == [")"]:
                block = ""
                continue
            directive = block or words.pop(0)
            if words == ["("]:
                block = directive
            elif directive == "go":
                self.add("runtime:go", n, words[0])
            elif directive == "require" and "indirect" not in comment:
                self.add("go:" + words[0], n, words[1])
            elif directive == "replace":
                new = words[words.index("=>") + 1:]
                if len(new) == 2:
                    self.add("go:" + new[0], n, new[1])
            elif directive not in {"module", "require", "exclude", "retract", "toolchain", "tool", "godebug"}:
                raise ValueError(f"line {n}")
        if block:
            raise ValueError

    def image(self, ref, n):
        ref = ref.split("@", 1)[0]
        if "$" in ref:
            return
        name, sep, tag = ref.rpartition(":")
        if not sep or "/" in tag:
            name, tag = ref, ""
        self.add("image:" + name, n, tag)

    def dockerfile(self, text):
        stages = set()
        found = False
        for n, row in enumerate(text.splitlines(), 1):
            if match := re.match(r"(?i)^\s*FROM\s+(?:--\S+\s+)*(\S+)(?:\s+AS\s+(\S+))?", row):
                found = True
                if match[1] not in stages and match[1] != "scratch":
                    self.image(match[1], n)
                if match[2]:
                    stages.add(match[2])
            elif match := re.match(r"(?i)^\s*(?:RUN|CMD|ENTRYPOINT)\s+(.+)", row):
                cmd = match[1]
                if cmd.startswith("["):
                    cmd = shlex.join(json.loads(cmd))
                self.command(cmd, n)
        if not found:
            raise ValueError

    def jobs(self, text, workflow):
        data = _yaml(text)
        if not isinstance(data.get("jobs" if workflow else "services"), dict):
            raise ValueError
        if not workflow:
            self.add("cli:docker-compose")
        rows = text.splitlines()
        end = 0
        for n, row in enumerate(rows, 1):
            if n <= end:
                continue
            if not row.strip() or row.lstrip().startswith("#"):
                continue
            indent = len(row) - len(row.lstrip())
            match = re.match(r"^\s*(?:-\s+)?(image|container|uses|run|command|entrypoint):\s+(.+)", row)
            if not match:
                continue
            key, value = match.groups()
            value = value.split(" #", 1)[0].strip().strip("'\"")
            if key == "uses":
                if value.startswith("docker://"):
                    self.image(value[9:], n)
                elif not value.startswith("./"):
                    action, _, version = value.partition("@")
                    kind = "workflow:" if "/.github/workflows/" in action else "action:"
                    self.add(kind + action.lower(), n, version)
            elif key in {"image", "container"}:
                self.image(value, n)
            elif value.startswith(("|", ">")):
                block = indent + (2 if row.lstrip().startswith("-") else 0)
                end = n
                while end < len(rows) and (not rows[end].strip() or
                                           len(rows[end]) - len(rows[end].lstrip()) > block):
                    end += 1
                self.command("\n".join(rows[n:end]), n + 1)
            else:
                self.command(value, n)

    def script(self, text, make):
        if text.startswith("#!"):
            self.command(text.splitlines()[0][2:].replace("/usr/bin/env ", ""), 1)
        if make:
            text = re.sub(r"(?m)^[^\t\n][^\n]*", "", text)
        functions = re.findall(r"(?m)^\s*(\w+)\s*\(\)\s*{", text)
        self.command(text, 1, functions)

    def server(self, name, entry, n, lines):
        self.add("mcp:" + name, n)
        if "command" in entry:
            cmd = entry["command"]
            args = entry.get("args", [])
            if isinstance(cmd, list):
                cmd, args = cmd[0], cmd[1:]
            if not isinstance(args, list):
                raise ValueError
            self.executable(cmd, args, lines["command"], lines.get("args"))
        for key in ("url", "serverUrl", "server_url", "httpUrl"):
            if key in entry:
                url = urlsplit(entry[key])
                if url.hostname:
                    self.add("host:" + url.hostname, lines[key])

    def config(self, name, text):
        host = _HOSTS.get(name)
        if host:
            self.add("service:" + host)
        servers = {"mcp", "mcpServers", "mcp_servers", "servers"}

        def field(key, value, n):
            if host == "cloudflare-workers" and key in _BINDINGS:
                self.add("service:cloudflare-" + _BINDINGS[key], n, token=key)
            if host and key in {"command", "buildCommand", "startCommand", "installCommand", "preDeployCommand"}:
                self.command(value, n)

        if name.endswith(".toml"):
            configs = {}
            for table, key, value, n in _toml(text):
                if len(table) == 2 and table[0] in servers:
                    entry, _, lines = configs.setdefault(table[1], ({}, n, {}))
                    if key:
                        entry[key] = value
                        lines[key] = n
                else:
                    field(key or table[-1], value, n)
            for server, (entry, n, lines) in configs.items():
                self.server(server, entry, n, lines)
            return
        if name.endswith((".yml", ".yaml")):
            data = _yaml(text)
            numbers = _key_lines(text)

            def line(obj, key):
                return numbers[key].pop(0) if numbers[key] else 1
        else:
            data, line = _json(text, name.endswith(".jsonc"))

        def visit(obj):
            if isinstance(obj, dict):
                for key, value in obj.items():
                    if key in servers and not host:
                        for server, entry in value.items():
                            self.server(server, entry, line(value, server), {k: line(entry, k) for k in entry})
                    else:
                        field(key, value, line(obj, key))
                        if host and key not in {"envVars", "vars", "secrets"}:
                            visit(value)
            elif isinstance(obj, list):
                for item in obj:
                    visit(item)
        visit(data)

    def read(self, name):
        self.path = name
        path = self.root / name
        def read():
            return path.read_text(encoding="utf-8-sig")

        if path.name == "package.json":
            self.package(*_json(read()))
        elif path.name in _JS_LOCKS:
            self.js_lock(_JS_LOCKS[path.name], read())
        elif path.name in {"pnpm-workspace.yaml", "pnpm-workspace.yml"}:
            self.pnpm_workspace(read())
        elif path.name in {"pyproject.toml", "Pipfile"} or path.match("requirements*.txt"):
            self.python(path.name, read())
        elif path.name == "Cargo.toml":
            self.cargo(read())
        elif path.name in _PY_LOCKS or path.name == "Cargo.lock":
            self.language_lock(path.name, read())
        elif path.name in {"go.mod", "go.sum"}:
            self.go(read(), path.name == "go.sum")
        elif path.name.startswith("Dockerfile"):
            self.dockerfile(read())
        elif re.fullmatch(r"(?:docker-)?compose(?:[.-][\w.-]+)?\.ya?ml", path.name):
            self.jobs(read(), False)
        elif path.match(".github/workflows/*") and path.suffix in {".yml", ".yaml"}:
            self.jobs(read(), True)
        elif path.name.lower() in {"makefile", "gnumakefile"} or path.suffix == ".mk":
            self.script(read(), True)
        elif path.suffix in {".sh", ".bash", ".zsh"} or ("scripts" in Path(name).parts and not path.suffix):
            self.script(read(), False)
        elif path.name in _HOSTS or path.name in {"mcp.json", "mcp.jsonc", ".mcp.json", ".mcp.jsonc",
                                                 "mcp.toml", ".mcp.toml", "claude_desktop_config.json",
                                                 "opencode.json", "opencode.jsonc"} or path.match(".codex/config.toml"):
            self.config(path.name, read())
        elif path.name == ".env.example":
            for n, row in enumerate(read().splitlines(), 1):
                match = re.match(r"^\s*(?:export\s+)?([A-Z_][A-Z_0-9]*)\s*=", row)
                if match:
                    var = re.sub(r"^(?:NEXT_PUBLIC_|VITE_|PUBLIC_|REACT_APP_)", "", match[1])
                    prefix = var.split("_")[0]
                    if prefix in _PROVIDERS:
                        self.add("service:" + prefix.lower(), n, token=match[1], ambiguous=True)


def _inventory(repo):
    root = Path(repo).resolve()
    result = _Inventory(root)
    sources = []
    for name in _files(root):
        if Path(name).suffix in _JS_SOURCE | {".py", ".rs", ".go"}:
            sources.append(name)
        try:
            result.read(name)
        except (OSError, ValueError, TypeError, AttributeError, IndexError, KeyError, RecursionError) as exc:
            position = re.match(r"line (\d+)", str(exc))
            line = int(position[1]) if position else getattr(exc, "lineno", 1)
            result.errors.append(_finding(root, name, line, "MANIFEST_UNPARSED",
                                          "Could not parse supported evidence.",
                                          "Repair the file and rerun the ANATOMY.md#stack check."))
    result.resolve(sources)
    return result


def scan(repo):
    """Return canonical ID -> list of source dicts (path, line, version, token)."""
    return dict(sorted(_inventory(repo).tools.items()))


def _sections(text):
    heading = fence = ""
    text = re.sub(r"<!--[\s\S]*?-->", lambda m: "\n" * m[0].count("\n"), text)
    for n, row in enumerate(text.splitlines(), 1):
        row = row.strip()
        if row.startswith(("```", "~~~")):
            fence = "" if fence == row[:3] else fence or row[:3]
        elif not fence:
            if row.startswith("## "):
                heading = row[3:].strip()
            elif row:
                yield heading, n, row


def _major_ranges(version):
    """Major intervals only; hashes, tags and non-version references make no claim."""
    for part in version.replace("\\|", "|").split("||"):
        part = part.strip()
        hyphen = re.fullmatch(r"v?(\d+)(?:\.\d+)*\s*[-–]\s*v?(\d+)(?:\.\d+)*", part)
        if hyphen:
            yield int(hyphen[1]), int(hyphen[2])
            continue
        if not re.match(r"^[~^=<>v\s]*\d{1,6}(?!\d|[a-zA-Z])", part):
            continue
        low, high = 0, float("inf")
        for op, major, rest in re.findall(r"(>=|<=|>|<|==|~=|[~=^])?\s*v?(\d{1,6})((?:\.\d+)*)", part):
            number = int(major)
            if op.startswith("<"):
                exclusive = op == "<" and not rest.strip(".0")
                high = min(high, number - int(exclusive))
            elif op.startswith(">"):
                low = max(low, number)
            else:
                low = high = number
                break
        yield low, high


def _compatible(documented, actual):
    allowed = list(_major_ranges(documented))
    detected = list(_major_ranges(actual))
    return not allowed or not detected or any(
        a <= d and c <= b for a, b in allowed for c, d in detected
    )


def _path(link, home=""):
    """A root-relative path for a link written in ANATOMY.md."""
    path = unquote(link.split("#")[0])
    return posixpath.normpath(posixpath.join(home, path)) if path else ""


def _priority(src):
    path = Path(src["path"])
    manifest = path.name in {"package.json", "Cargo.toml", "go.mod", "pyproject.toml", "Pipfile"}
    return not manifest, not src["version"], len(path.parts), src["path"], src["line"]


def _coverage(inventory, text, record="ANATOMY.md"):
    root = inventory.root
    home = posixpath.dirname(record)
    stack, accounts, links = {}, {}, set()
    connections, notes = [], []

    def report(n, code, message, fix, severity="error"):
        inventory.errors.append(_finding(root, record, n, code, message, fix, severity))

    for section, n, raw in _sections(text):
        if section == "Stack":
            links.update(_path(target, home) for target in _LINK.findall(raw))
        if not raw.startswith("|"):
            continue
        cells = [cell.strip().strip("`") for cell in re.split(r"(?<!\\)\|", raw.strip("|"))]
        if cells[0] in {"ID", "Alias", "Caller", "Source"} or re.fullmatch(r":?-+:?", cells[0]):
            continue
        if section == "Stack":
            if (len(cells) != 4 or not _ID.fullmatch(cells[0]) or cells[0] in stack
                    or not cells[2] or not _LINK.search(cells[3])
                    or (cells[1] != "managed" and not list(_major_ranges(cells[1])))):
                report(n, "STACK_INVALID", "Invalid or duplicate stack row.",
                       "Give each ID a version, job and linked source in ANATOMY.md#stack.")
            else:
                stack[cells[0]] = cells[1]
        elif section == "Accounts":
            if (len(cells) != 6 or not re.fullmatch(r"[\w.-]+", cells[0])
                    or cells[0] in accounts or not all(cells) or not _ID.fullmatch(cells[1])):
                report(n, "ACCOUNT_INVALID", "Invalid or duplicate account.",
                       "Use one safe alias per account in ANATOMY.md#accounts.")
            else:
                accounts[cells[0]] = (cells[1], n)
        elif section == "How it connects":
            connections.append((n, cells))
        elif section == "Detection notes":
            notes.append((n, cells))

    for path in inventory.inventories - links:
        inventory.errors.append(_finding(root, path, 1, "INVENTORY_MISSING", "Unlinked transitive inventory.",
                                         f"Link [{path}]({posixpath.relpath(path, home or '.')}) in ANATOMY.md#stack."))
    for service, n in accounts.values():
        if service not in stack:
            report(n, "ACCOUNT_UNMAPPED", f"Unknown account service {service}.",
                   f"Add {service} to ANATOMY.md#stack or correct the account.")
    for n, row in connections:
        if len(row) != 4 or not all(row):
            report(n, "CONNECTION_INVALID", "Incomplete connection.",
                   "Give the caller, destination, action and account in ANATOMY.md#how-it-connects.")
        elif row[3].lower() != "none" and row[3] not in accounts:
            report(n, "ACCOUNT_UNMAPPED", "Connection references an unknown account.",
                   "Use an alias from ANATOMY.md#accounts or none.")
        elif _ID.fullmatch(row[1]) and row[1] not in stack:
            report(n, "TOOL_MISSING", f"Unknown connection destination {row[1]}.",
                   f"Add {row[1]} to ANATOMY.md#stack.")

    evidence = defaultdict(list)
    for sources in inventory.tools.values():
        for src in sources:
            evidence[src["path"], src["token"]].append(src)
    mapped = set()
    for n, row in notes:
        source, token, target, reason = (row + [""] * 4)[:4]
        link = _LINK.fullmatch(source)
        path = _path(link[1], home) if link else _path(source)
        key = path, token
        if (len(row) != 4 or not path or not token or reason.lower() in {"", "none", "unknown"}
                or re.search(r"[*?\[\]]", path + token) or key in mapped
                or (target != "non-tool" and target not in stack)
                or any(not src.get("ambiguous") for src in evidence[key])):
            report(n, "NOTE_INVALID", "Invalid detection mapping or suppression of a real tool.",
                   "Map one ambiguous path and token to ANATOMY.md#stack or justify a non-tool.")
        elif not evidence[key]:
            report(n, "NOTE_STALE", "The source and token no longer match a detection.",
                   "Remove the stale note from ANATOMY.md#detection-notes.", "warning")
        else:
            mapped.add(key)
    return stack, mapped


def check_anatomy(repo):
    """Return actionable coverage errors and warnings, in source order."""
    inventory = _inventory(repo)
    root = inventory.root
    findings = inventory.errors
    record = place(root, "ANATOMY.md")
    file = root / record
    try:
        text = file.read_text(encoding="utf-8-sig") if not file.is_symlink() and file.is_file() else ""
    except (OSError, UnicodeError):
        findings.append(_finding(root, record, 1, "MANIFEST_UNPARSED",
                                 "Cannot read ANATOMY.md.", "Save ANATOMY.md as UTF-8."))
        text = ""
    stack, mapped = _coverage(inventory, text, record)
    for tool, sources in sorted(inventory.tools.items()):
        sources = [s for s in sources if (s["path"], s["token"]) not in mapped]
        if not sources:
            continue
        if tool not in stack:
            src = min(sources, key=_priority)
            findings.append(_finding(root, src["path"], src["line"], "TOOL_MISSING",
                                     f"{tool} is not documented.", f"Add {tool} to ANATOMY.md#stack."))
        else:
            for src in sources:
                if not _compatible(stack[tool], src["version"]):
                    findings.append(_finding(root, src["path"], src["line"], "TOOL_VERSION",
                                             f"{tool} has an incompatible documented major.",
                                             f"Correct the version of {tool} in ANATOMY.md#stack."))
                    break
    return sorted(findings, key=lambda f: (f["path"], f["line"], f["code"]))
