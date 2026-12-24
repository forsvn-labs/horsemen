# Progress

## 2026-12-25

**Shipped:**

- The viewer's Diary shows a day with several outcomes as a list, not as one long heading. The product list, the activity feed and the overview read as sentences.
- When the viewer cannot read a repository, the notice names it. A fork or a mirror of another workspace's repository gives no notice.
- Public links open without sign-in again. The public-read token is renewed and expires on 2027-12-19.
- Sign-in survives one failed request to GitHub. If sign-in still fails, the page names the step and GitHub's status.

**For people:** A quarter of the days in the owner's Diaries were hard to read, and the notice did not say which repository to correct. Public links showed the sign-in page, because the token had expired. One of two real sign-ins on the live site failed without a reason.

**Next:** Move the remaining projects when the owner returns to them.

**Blocked:** None

**Proof:** [PR #96](https://github.com/forsvn-labs/horsemen/pull/96) · [PR #97](https://github.com/forsvn-labs/horsemen/pull/97) · [PR #98](https://github.com/forsvn-labs/horsemen/pull/98) · [Worker tests](../worker/test/worker.test.js) · [Viewer tests](../tests/viewer.test.mjs) · [Browser checks](../scripts/test_catalog_e2e.py) · [Try it](https://horsemen.forsvn.com/forsvn-labs/horsemen?view=public&record=progress) · [Try it](FEATURES.md#viewer) · [Try it](https://horsemen.forsvn.com/forsvn-labs/horsemen?view=public) · [Try it](https://horsemen.forsvn.com/auth/login)

## 2026-12-24

**Shipped:** The hosted viewer is live with the new folder, and 28 projects moved to it. Each project's documents now live in one folder, `.horsemen/`, and the master shows every project's folder inside its own. `horsemen open` starts the Library, a website on your own computer with 12 themes to switch between. Agents read the same documents with four commands or through an MCP server. The roll-up and the Diary now show a section such as “Open work” apart from the proof.

**For people:** The owner asked for one place per project to catch up, with no GitHub connection and a design worth opening.

**Next:** Move the remaining projects when the owner returns to them.

**Blocked:** None

**Proof:** [PR #92](https://github.com/forsvn-labs/horsemen/pull/92) merged as [f0a3361](https://github.com/forsvn-labs/horsemen/commit/f0a3361). [PR #94](https://github.com/forsvn-labs/horsemen/pull/94) merged as [123b01e](https://github.com/forsvn-labs/horsemen/commit/123b01e). Worker `74c9158b-4f03-48a2-8268-d413977f3a7f` passed the [health check](https://horsemen.forsvn.com/healthz). [Try it](FEATURES.md#open-the-library) · [Every page in every theme](../scripts/test_library_e2e.py) · [Folder tests](../tests/test_folder.py) · [Reader and MCP tests](../tests/test_library.py)

## 2026-12-16

**Shipped:** `horsemen press` turns every product's records into a newsstand: a Gazette for what shipped, a Manifesto for vision, a Diary for next and blocked, a Blueprint for the stack and a Magazine for features. Readers cross items out and follow **Next unread** until they are current. `--demo` shows a fictional workspace; `--capture` adds live screenshots of each product's public pages. All 204 pages of the FORSVN workspace (16 products, 6 media, 2 widths) open without a browser error.

**For people:** The owner asked for records people want to read, with screenshots and an intuitive way around.

**Next:** Sync read marks per GitHub user and offer the Press on the hosted viewer. Today it is local only.

**Blocked:** None

**Proof:** [Try it](FEATURES.md#read-the-press) · [Browser checks](../scripts/test_press_e2e.py) · [Server tests](../tests/test_press.py) · [Properties](../tests/press.test.mjs)

## 2026-12-14

**Shipped:** The hosted viewer shows your workspaces in about 0.4 s on a return visit, down from 26.4 s. It reads GitHub again only for repositories with a new push, and the browser keeps page files until the next deploy. A first visit on a new device takes 4.3–5.1 s for 81 repositories, down from 26.4 s: it reads 5 repositories per request, in parallel. Sign-in and the first-visit loading screen open on a wallpaper of four riders at golden hour, and workspace headers show red, blue and yellow light over a dark mesa.

**For people:** The owner said the viewer was “too slow” and asked for it to be much faster and more inspiring.

**Next:** A first visit still lists each GitHub App installation's repositories one after another (about 2 s) before discovery starts. List them in parallel if first visits matter more.

**Blocked:** None

**Proof:** [PR #83](https://github.com/forsvn-labs/horsemen/pull/83) merged as [94145ae](https://github.com/forsvn-labs/horsemen/commit/94145ae). [PR #85](https://github.com/forsvn-labs/horsemen/pull/85) merged as [b911fbd](https://github.com/forsvn-labs/horsemen/commit/b911fbd). [PR #87](https://github.com/forsvn-labs/horsemen/pull/87), [#88](https://github.com/forsvn-labs/horsemen/pull/88) and [#89](https://github.com/forsvn-labs/horsemen/pull/89) merged as [f6287f6](https://github.com/forsvn-labs/horsemen/commit/f6287f6). Worker `e10a780f-ede2-4b62-bd2d-b6ef741bdcfd` passed the [health check](https://horsemen.forsvn.com/healthz). Live timings were measured in a signed-in browser. [Try it](FEATURES.md#viewer)

## 2026-12-13

**Shipped:** Horsemen v3 went live at [horsemen.forsvn.com](https://horsemen.forsvn.com). The first FORSVN setup ran in a plain folder. A second run printed `No changes.` Thirteen child repositories merged their v3 migrations.

**For people:** The owner approved our promise: “Every FORSVN product in one room: what shipped today, what comes next, and where everything lives.”

**Next:** The master runs as its own repository, [forsvn-labs/forsvn](https://github.com/forsvn-labs/forsvn), after [#78](https://github.com/forsvn-labs/horsemen/pull/78). CI on pull requests takes 49 s after [#79](https://github.com/forsvn-labs/horsemen/pull/79). The owner pastes the Horsemen block that `horsemen check` prints into the linked `dotfiles/AGENTS.md`.

**Blocked:** None

**Proof:** [PR #77](https://github.com/forsvn-labs/horsemen/pull/77) merged as [09a083f](https://github.com/forsvn-labs/horsemen/commit/09a083f). Worker `26b222f2-36b5-49d2-bad3-5a7b53352996` passed the [health check](https://horsemen.forsvn.com/healthz). [Try it](FEATURES.md#start-a-workspace)

## 2026-12-07

**Shipped:**
- Shipped user-facing changes now link straight to the feature or its instructions.
- The repository skill now keeps a feature guide, tool map and shipped diary with links to proof and decisions. DESIGN.md now includes taste and rationale.

**For people:** Not recorded

**Next:** Not recorded

**Blocked:** Not recorded

**Proof:** [PR #75](https://github.com/forsvn-labs/horsemen/pull/75) · [Try it](FEATURES.md#try-a-shipped-change) · [Design merge](https://github.com/forsvn-labs/horsemen/pull/75) · [Skill change](https://github.com/forsvn-labs/horsemen/commit/2bf836655349e47124c057a5598466bf344054e5) · [Try it](FEATURES.md#agent-skill)

## 2026-12-06

**Shipped:**
- Verification now runs tests in parallel, caches CI setup, and supports the merge queue and a local pre-push check.
- The Worker dependency tree pins ws 8.23.1. The build requires setuptools 78.1.1 through 84.x. The pre-push check isolates test repositories.

**For people:** Not recorded

**Next:** Not recorded

**Blocked:** Not recorded

**Proof:** [Test runner](https://github.com/forsvn-labs/horsemen/pull/70) · [CI and hook](https://github.com/forsvn-labs/horsemen/pull/72) · [Worker lock](https://github.com/forsvn-labs/horsemen/pull/73) · [Build and hook](https://github.com/forsvn-labs/horsemen/pull/74)

## 2026-12-05

**Shipped:** Catch-up home is live on horsemen.forsvn.com (Worker version 2c0c368b): DECISIONS.md as an optional fifth record, changes since an anchor, five signal rules, and the Home overlay with Since and Mark caught up.

**For people:** Not recorded

**Next:** Not recorded

**Blocked:** Not recorded

**Proof:** [PR #68](https://github.com/forsvn-labs/horsemen/pull/68) · [Home screenshot](https://github.com/user-attachments/assets/49728130-bd73-45c5-aeb5-2a23ef878769) · [Try it](https://horsemen.forsvn.com/forsvn-labs/horsemen)

## 2026-12-04

**Shipped:** TASTE.md joins DESIGN.md as an optional design record; `horsemen check` validates both, and the viewer shows a Taste card.

**For people:** Not recorded

**Next:** Not recorded

**Blocked:** Not recorded

**Proof:** [PR #66](https://github.com/forsvn-labs/horsemen/pull/66) · [Try it](FEATURES.md#design-and-taste)

## 2026-12-02

**Shipped:**
- ANATOMY draws its connections in Mermaid and gives major versions; code blocks do not count against budgets.
- Horsemen v2: four lean records, no BRAIN, no hooks.
- `horsemen check` accepts a record dated today in any time zone.
- One GitHub sign-in reads and saves canvases; there is no second editor app.

**For people:** Not recorded

**Next:** Not recorded

**Blocked:** Not recorded

**Proof:** [PR #65](https://github.com/forsvn-labs/horsemen/pull/65) · [Try it](ANATOMY.md#how-it-connects) · [PR #64](https://github.com/forsvn-labs/horsemen/pull/64) · [Try it](FEATURES.md#start) · [PR #63](https://github.com/forsvn-labs/horsemen/pull/63) · [Try it](FEATURES.md#cli) · [PR #50](https://github.com/forsvn-labs/horsemen/pull/50) · [Try it](https://github.com/forsvn-labs/horsemen/blob/db435c6c9d64ddf67403c95d80417599b9b8d1a8/web/README.md#edit-a-canvas-hosted)
