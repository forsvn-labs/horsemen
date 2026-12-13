"""Offline tests of the scanner and ANATOMY coverage contract."""
import json
from pathlib import Path
import subprocess
import tempfile
import unittest

from horsemen_core.anatomy_scan import check_anatomy, scan


FIXTURES = Path(__file__).parent / "fixtures" / "anatomy"
STACK = """## Stack

| ID | Version | Job | Source |
| --- | --- | --- | --- |
"""


class AnatomyTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.git("init", "-q")

    def git(self, *args):
        subprocess.run(["git", *args], cwd=self.root, check=True, capture_output=True)

    def write(self, path, text):
        file = self.root / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(text, encoding="utf-8")

    def fixture(self, name):
        folder = FIXTURES / name
        for file in folder.rglob("*.fixture"):
            data = file.read_text(encoding="utf-8")
            if name == "nook" and file.name == "package.json.fixture":
                # Preserve the spec's React line after removing unrelated entries.
                data = data.replace('    "react"', '\n' * 50 + '    "react"')
            self.write(file.relative_to(folder).with_suffix(""), data)

    def test_conquistador(self):
        self.fixture("conquistador")
        tools = scan(self.root)
        self.assertTrue({"npm:jose", "npm:pele", "runtime:node"} <= tools.keys())
        self.assertEqual(tools["runtime:node"][0]["version"], ">=22.18")

    def test_nook_requires_nested_manifest_and_exact_id(self):
        self.fixture("nook")
        self.assertTrue({"npm:react", "npm:@playwright/test", "service:cloudflare-workers"}
                        <= scan(self.root).keys())
        react = "| `npm:react` | 19 | UI | [app](app/package.json) |\n"
        record = STACK + react + """| npm:@playwright/test | 1 | tests | [app](app/package.json) |
| service:cloudflare-workers | managed | host | [config](app/wrangler.jsonc) |
| npm:react-dom | 19 | renderer | [app](app/package.json) |

## How it connects
```mermaid
graph LR
  npm:react --> browser
```
"""
        self.write("ANATOMY.md", record)
        self.assertEqual(check_anatomy(self.root), [])
        self.write("ANATOMY.md", record.replace(react, ""))
        finding, = check_anatomy(self.root)
        self.assertEqual(set(finding), {"repo", "path", "line", "code", "severity", "message", "fix"})
        self.assertEqual((finding["code"], finding["path"], finding["line"], finding["severity"]),
                         ("TOOL_MISSING", "app/package.json", 53, "error"))
        self.assertIn("npm:react", finding["message"])
        self.assertIn("ANATOMY.md#stack", finding["fix"])

    def test_untracked_ignored_tracked_child_and_symlink(self):
        self.write("tracked/package.json", '{"dependencies":{"one":"1"}}')
        self.git("add", "tracked")
        self.write(".gitignore", "tracked/\nignored/\n")
        for folder in ("child", "ignored", "new", "linked"):
            self.write(f"{folder}/package.json", '{"dependencies":{"' + folder + '":"2"}}')
        self.git("init", "-q", "child")
        self.write("linked/.git", "gitdir: ../elsewhere\n")
        (self.root / "package.json").symlink_to("ignored/package.json")
        self.assertEqual(set(scan(self.root)), {"npm:one", "npm:new"})

    def test_aliases_workspaces_scripts_and_lines(self):
        self.write("package.json", """{
  "workspaces": ["packages/*"],
  "packageManager": "pnpm@9.1",
  "optionalDependencies": {"alias":"npm:@acme/tool@^1"},
  "peerDependencies": {"react":"^19"},
  "scripts": {"check":"tsc && node -v; touch EXECUTED"}
}""")
        self.write("packages/ui/package.json", '{\n"devDependencies": {\n"typescript": "~5.8"\n}}')
        tools = scan(self.root)
        self.assertTrue({"npm:@acme/tool", "manager:pnpm", "runtime:node", "npm:react"} <= tools.keys())
        self.assertNotIn("npm:alias", tools)
        self.assertEqual([(s["path"], s["line"], s["version"]) for s in tools["npm:typescript"]],
                         [("package.json", 6, ""), ("packages/ui/package.json", 3, "~5.8")])
        self.assertFalse((self.root / "EXECUTED").exists())

    def test_lock_roots_inventory_per_workspace_and_promotions(self):
        self.write("a/bun.lock", """{
  "workspaces":{"":{"dependencies":{"alias":"npm:real@^2"}}},
  "packages":{"alias":["real@2.4.1"],"nested":["nested@1.0"],"plain":["plain@3"]},
}""")
        self.write("a/src/use.ts", 'import { x } from "nested/something";\n')
        self.write("b/package-lock.json", json.dumps({"lockfileVersion": 3, "packages": {
            "": {"devDependencies": {"vite": "^5"}},
            "packages/foo": {"optionalDependencies": {"bar": "3"}},
            "node_modules/vite": {"version": "5.4.0"},
            "node_modules/extra": {"version": "9"},
        }}))
        self.write("b/package.json", '{"scripts":{"dev":"vite --host"}}')
        self.write("c/pnpm-lock.yaml", """lockfileVersion: '9.0'
importers:
  .:
    dependencies:
      ui:
        specifier: npm:@acme/ui@^2
        version: '@acme/ui@2.1.0'
packages:
  '@acme/ui@2.1.0':
    resolution: {integrity: test}
  extra@2.0.0: {}
""")
        self.write("d/yarn.lock", '''# yarn lockfile v1
"tool@^1":
  version "1.2.3"
"lib@^1":
  version "1.3.0"
''')
        self.write("d/package.json", '{"dependencies":{"tool":"^1"}}')
        tools = scan(self.root)
        self.assertTrue({"manager:bun", "manager:npm", "manager:pnpm", "manager:yarn",
                         "npm:real", "npm:nested", "npm:vite", "npm:bar", "npm:@acme/ui",
                         "npm:tool"} <= tools.keys())
        self.assertFalse({"npm:extra", "npm:lib", "npm:plain", "npm:alias", "cli:vite"} & tools.keys())
        self.assertEqual({s["version"] for s in tools["npm:tool"]}, {"^1", "1.2.3"})
        self.assertIn("a/src/use.ts", {s["path"] for s in tools["npm:nested"]})
        self.write("ANATOMY.md", STACK + "Lock inventories: [a](a/bun.lock) · [b](./b/package-lock.json)\n")
        missing = [f["path"] for f in check_anatomy(self.root) if f["code"] == "INVENTORY_MISSING"]
        self.assertEqual(missing, ["c/pnpm-lock.yaml", "d/yarn.lock"])

    def test_python_groups_locks_and_build_requirements(self):
        self.write("pyproject.toml", """[build-system]
requires = ["setuptools>=65", "wheel"]
[project]
requires-python = ">=3.10"
dependencies = [
    "HTTP_X[socks]>=1; python_version > '3'",
]
[project.optional-dependencies]
dev = ["pytest-cov"]
[dependency-groups]
test = ["Ruff", {include-group = "lint"}]
[tool.poetry.group.dev.dependencies]
black = {version = "^24", extras = ["d"]}
""")
        self.write("requirements-dev.txt", "# Test\nhttp.x==1.3\n-r requirements.txt\n")
        self.write("uv.lock", """version = 1
[[package]]
name = "http-x"
version = "1.3"
[[package]]
name = "indirect"
version = "9.0"
[[package]]
name = "example"
source = { editable = "." }
dependencies = [{name = "local-only"}]
""")
        self.write("poetry.lock", '[[package]]\nname = "other"\nversion = "1"\n')
        self.write("Pipfile.lock", '{"default":{"extra":{"version":"==2"}}}')
        self.write("src/main.py", "import indirect as dep\n")
        tools = scan(self.root)
        self.assertTrue({"pypi:setuptools", "pypi:wheel", "pypi:pytest-cov", "pypi:ruff",
                         "pypi:black", "pypi:indirect", "pypi:local-only", "runtime:python",
                         "manager:uv", "manager:poetry", "manager:pipenv"} <= tools.keys())
        self.assertNotIn("pypi:other", tools)
        self.assertEqual({(s["path"], s["line"]) for s in tools["pypi:http-x"]},
                         {("requirements-dev.txt", 2), ("pyproject.toml", 6), ("uv.lock", 3)})

    def test_rust_and_go(self):
        self.write("Cargo.toml", """[package]
rust-version = "1.79"
[dependencies]
local = {package = "actual", version = "2"}
[workspace.dependencies]
serde = "1"
[dev-dependencies.testkit]
version = "3"
""")
        self.write("Cargo.lock", '[[package]]\nname = "transitive"\nversion = "9"\n')
        self.write("go.mod", """module example.org/project
go 1.22
require (
    example.org/Old v1.0.0
    example.org/dep v2.0.0 // indirect
)
replace example.org/Old => example.org/New v1.2.0
""")
        self.write("go.sum", "example.org/New v1.2.0/go.mod h1:test\nexample.org/dep v2.0.0 h1:test\n")
        tools = scan(self.root)
        self.assertTrue({"runtime:rust", "manager:cargo", "cargo:actual", "cargo:serde",
                         "cargo:testkit", "runtime:go", "go:example.org/New"} <= tools.keys())
        self.assertFalse({"cargo:local", "cargo:transitive", "go:example.org/dep"} & tools.keys())
        self.assertEqual([f["path"] for f in check_anatomy(self.root) if f["code"] == "INVENTORY_MISSING"],
                         ["Cargo.lock", "go.sum"])

    def test_containers_workflows_installers_and_scripts(self):
        self.write("Dockerfile.dev", """FROM --platform=$BUILDPLATFORM node:22-alpine AS build
RUN npm install -g prettier@3 && npx tsc
FROM build
""")
        self.write("compose.yaml", """services:
  cache:
    image: redis:7
  db:
    image: postgres:16
""")
        self.write(".github/workflows/test.yml", """on: [push]
jobs:
  run:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: |
          pip install pytest
          bunx wrangler deploy
  ship:
    uses: example/ci/.github/workflows/ship.yml@main
""")
        self.write("scripts/build", "#!/usr/bin/env bash\nset -e\ncargo install ripgrep\n")
        self.write("Makefile", "ship:\n\t@docker build . && gh release create\n")
        tools = scan(self.root)
        self.assertTrue({"image:node", "image:redis", "image:postgres", "action:actions/checkout",
                         "workflow:example/ci/.github/workflows/ship.yml", "npm:typescript",
                         "npm:prettier", "pypi:pytest", "npm:wrangler", "cargo:ripgrep",
                         "cli:docker", "cli:gh", "cli:bash"} <= tools.keys())
        self.assertNotIn("image:build", tools)
        self.assertEqual(tools["action:actions/checkout"][0]["version"], "v4")
        self.assertEqual(tools["pypi:pytest"][0]["line"], 8)

    def test_providers_bindings_and_mcp_never_disclose_values(self):
        self.write("wrangler.toml", """name = 'demo'
[[d1_databases]]
binding = 'DATABASE'
[[env.prod.r2_buckets]]
binding = 'ASSETS'
""")
        self.write("web/wrangler.json", '{"kv_namespaces":[{"binding":"CACHE"}]}')
        self.write("vercel.json", '{"buildCommand":"pnpm build"}')
        self.write("netlify.toml", '[build]\ncommand = "bun run build"\n')
        self.write(".env.example", "export STRIPE_SECRET_KEY=PRIVATE_VALUE\nAWS_REGION=PRIVATE_VALUE\n")
        self.write(".env", "OPENAI_API_KEY=PRIVATE_VALUE\n")
        self.write(".mcp.json", json.dumps({"mcpServers": {
            "files": {"command": "npx", "args": ["-y", "@example/files", "--key", "PRIVATE_VALUE"]},
            "remote": {"url": "https://user:PRIVATE_VALUE@api.example.test/mcp?secret=PRIVATE_VALUE"},
        }}))
        self.write(".codex/config.toml", '[mcp_servers.local]\ncommand = "uvx"\nargs = ["example-server"]\n')
        tools = scan(self.root)
        self.assertTrue({"service:cloudflare-workers", "service:cloudflare-d1", "service:cloudflare-r2",
                         "service:cloudflare-kv", "service:vercel", "service:netlify", "manager:pnpm",
                         "service:stripe", "service:aws", "mcp:files", "mcp:remote", "mcp:local",
                         "host:api.example.test", "npm:@example/files", "pypi:example-server"} <= tools.keys())
        self.assertNotIn("service:openai", tools)
        self.assertNotIn("PRIVATE_VALUE", json.dumps([tools, check_anatomy(self.root)]))

    def test_parse_errors_are_local_sorted_and_redacted(self):
        self.write("z/package.json", '{\n"dependencies": PRIVATE_VALUE\n}')
        self.write("a/pyproject.toml", "[project]\ndependencies = [\n")
        self.write("compose.yml", "services: [\n")
        self.write("ok/package.json", '{"dependencies":{"visible":"1"}}')
        findings = check_anatomy(self.root)
        self.assertEqual([(f["path"], f["code"]) for f in findings], [
            ("a/pyproject.toml", "TOOL_MISSING"), ("a/pyproject.toml", "MANIFEST_UNPARSED"),
            ("compose.yml", "MANIFEST_UNPARSED"), ("ok/package.json", "TOOL_MISSING"),
            ("z/package.json", "MANIFEST_UNPARSED"),
        ])
        self.assertEqual(findings[-1]["line"], 2)
        self.assertNotIn("PRIVATE_VALUE", json.dumps(findings))

    def test_embedded_code_redirection_and_workflow_matrix_are_data(self):
        self.write(".github/workflows/ci.yml", """jobs:
  test:
    strategy:
      matrix:
        task:
          [
            lint,
            test,
          ]
    steps:
      - run: |
          python3 -c '
          import sys
          print(sys.argv)
          '
          echo "ok" >&2
          node <<'EOF'
          const something = 2
          EOF
          git status
""")
        self.write("scripts/check.sh", "awk '\n  bad = 1\n  print bad\n' file\n")
        tools = scan(self.root)
        self.assertEqual(set(tools), {"runtime:python", "runtime:node", "cli:git", "cli:awk"})
        self.assertEqual(tools["cli:git"][0]["line"], 20)
        self.assertNotIn("MANIFEST_UNPARSED", [f["code"] for f in check_anatomy(self.root)])

    def test_stack_version_account_and_connections(self):
        self.write("package.json", '{"dependencies":{"ui":"^19.1", "router":"2.5"}}')
        record = STACK + """| npm:ui | 17-18 | UI | [app](package.json) |
| npm:router | >=2,<3 | routing | [app](package.json) |
| service:demo | managed | host | [app](package.json) |
## How it connects
| Caller | Destination | Data or action | Account |
| --- | --- | --- | --- |
| app | `service:demo` | fetch | `missing` |
| local | `service:demo` | public | none |
## Accounts
| Alias | Service ID | Environment | Owner and role | Access route | Credential name |
| --- | --- | --- | --- | --- | --- |
| team | `service:demo` | test | reader | request | TOKEN |
"""
        self.write("ANATOMY.md", record)
        self.assertEqual([f["code"] for f in check_anatomy(self.root)],
                         ["ACCOUNT_UNMAPPED", "TOOL_VERSION"])
        self.write("ANATOMY.md", record.replace("missing", "team").replace("17-18", "18-20"))
        self.assertEqual(check_anatomy(self.root), [])

    def test_notes_need_exact_source_token_mapping_reason_and_ambiguous_evidence(self):
        self.write(".env.example", "STRIPE_TOKEN=example\nGITHUB_TOKEN=example\n")
        self.write("package.json", '{"dependencies":{"real":"^1"}}')
        record = STACK + """| service:github-app | managed | links | [vars](.env.example) |
## Detection notes
| Source | Token | Mapped ID or non-tool | Reason |
| --- | --- | --- | --- |
| [vars](.env.example) | `STRIPE_TOKEN` | non-tool | Dummy fixture for parser tests |
| [vars](.env.example) | `GITHUB_TOKEN` | service:github-app | Read-only app access |
| [vars](.env.example) | `OLD_TOKEN` | non-tool | Removed fixture |
| [manifest](package.json) | real | non-tool | Ignore this dependency |
| [all](*) | * | non-tool | Ignore everything |
"""
        self.write("ANATOMY.md", record)
        findings = check_anatomy(self.root)
        self.assertEqual([(f["code"], f["severity"]) for f in findings], [
            ("NOTE_STALE", "warning"), ("NOTE_INVALID", "error"), ("NOTE_INVALID", "error"),
            ("TOOL_MISSING", "error"),
        ])
        self.assertIn("npm:real", findings[-1]["message"])
        self.write("ANATOMY.md", record.replace("service:github-app | Read-only", "service:unknown | Read-only")
                   .replace("Dummy fixture for parser tests", ""))
        findings = check_anatomy(self.root)
        self.assertEqual(sum(f["code"] == "NOTE_INVALID" for f in findings), 4)
        self.assertEqual(sum(f["code"] == "TOOL_MISSING" for f in findings), 3)

    def test_yarn_workspace_pnpm_catalog_and_workspace_scoped_lock(self):
        self.write("a/yarn.lock", '''__metadata:
  version: 8
"app@workspace:.":
  version: 0.0.0-use.local
  dependencies:
    ui: "npm:^3.0"
"ui@npm:^3.0":
  version: 3.2.1
''')
        self.write("b/package-lock.json", '{"packages":{"node_modules/ui":{"version":"1.0"}}}')
        self.write("c/pnpm-workspace.yaml", "packages:\n  - apps/*\ncatalog:\n  vite: ^6.0\n")
        self.write("c/apps/web/package.json", '{"devDependencies":{"vite":"catalog:"}}')
        tools = scan(self.root)
        self.assertEqual({s["version"] for s in tools["npm:ui"]}, {"^3.0", "3.2.1"})
        self.assertIn("^6.0", {s["version"] for s in tools["npm:vite"]})
        self.assertIn("manager:pnpm", tools)
        self.assertEqual([f["path"] for f in check_anatomy(self.root) if f["code"] == "INVENTORY_MISSING"],
                         ["b/package-lock.json"])

    def test_scripts_static_calls_no_evaluation_and_invalid_toml(self):
        self.write("scripts/ci.py", """#!/usr/bin/env python3
import subprocess
subprocess.run(["git", "status"])
subprocess.run(["touch", "EXECUTED"])
""")
        self.write("scripts/launch.js", """#!/usr/bin/env node
spawnSync("gh", ["issue", "list"])
""")
        self.write("scripts/build.sh", "build() { echo ok; }\nif true; then build; fi\n")
        self.write("bad/wrangler.toml", 'name = "one"\nname = "two"\n')
        tools = scan(self.root)
        self.assertTrue({"runtime:node", "runtime:python", "cli:gh", "cli:git"} <= tools.keys())
        self.assertNotIn("cli:build", tools)
        self.assertFalse((self.root / "EXECUTED").exists())
        self.assertEqual([(f["path"], f["line"]) for f in check_anatomy(self.root)
                          if f["code"] == "MANIFEST_UNPARSED"], [("bad/wrangler.toml", 2)])

    def test_fenced_and_commented_rows_do_not_count(self):
        self.write("package.json", '{"dependencies":{"ui":"1"}}')
        self.write("yarn.lock", 'lib@^1:\n  version "1.2.3"\n')
        self.write("ANATOMY.md", STACK + """<!--
| npm:ui | 1 | test | [app](package.json) |
-->
```
| manager:yarn | 1 | test | [lock](yarn.lock) |
```
""")
        self.assertEqual({f["code"] for f in check_anatomy(self.root)},
                         {"TOOL_MISSING", "INVENTORY_MISSING"})

    def test_finding_prefers_direct_root_declaration_over_scripts_and_nested_manifests(self):
        self.write("package.json", """{
  "scripts": {"test":"node -v && playwright test"},
  "engines": {"node": ">=22"},
  "devDependencies": {"@playwright/test":"1"}
}""")
        self.write("app/package.json", '{"engines":{"node":">=20"}}')
        self.assertEqual([(f["path"], f["line"]) for f in check_anatomy(self.root)],
                         [("package.json", 3), ("package.json", 4)])
        self.assertEqual(len(scan(self.root)["runtime:node"]), 3)

    def test_mcp_options_are_not_package_names_and_executable_is_located(self):
        self.write("mcp.json", """{
  "servers": {
    "demo": {
      "command": "npx",
      "args": ["--token", "PRIVATE_VALUE", "@example/demo"],
      "env": {"OPENAI_API_KEY": "PRIVATE_VALUE"}
    }
  }
}""")
        tools = scan(self.root)
        self.assertNotIn("private_value", json.dumps(tools).lower())
        self.assertEqual(tools["manager:npm"][0]["line"], 4)
        self.assertEqual(tools["npm:@example/demo"][0]["line"], 5)
