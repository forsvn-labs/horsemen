# Changelog

## Unreleased

### Horsemen v3 preview

- One folder holds a project's documents: `.horsemen/`. README and CHANGELOG stay in the root, and one link keeps DESIGN.md where design tools look. The master has the same folder, with a link to each project's folder under `projects/`. Projects that still use the root stay readable. `horsemen migrate --apply` moves them and updates every link. [Move your documents](.horsemen/FEATURES.md#migrate-a-product)
- Read every document in the Library with `horsemen open`. It runs on your computer and needs no GitHub connection. A tree nests projects like the folders do. Press `t` for 12 themes, set one for everything or one for each project, or let each document take the theme that suits it. [Open the Library](.horsemen/FEATURES.md#open-the-library)
- Agents read any document with `horsemen ls`, `read`, `find` and `vault`, or through the read-only MCP server `horsemen mcp`. [Read as an agent](.horsemen/FEATURES.md#read-as-an-agent)
- Read every product as a newsstand with `horsemen press`: a Gazette for what shipped, a Manifesto for vision, a Diary for next and blocked, a Blueprint for the stack and a Magazine for features. Mark items read to cross them out, and follow **Next unread** until you are current. `--demo` shows a fictional workspace. `--capture` adds live screenshots. [Read the Press](.horsemen/FEATURES.md#read-the-press)
- Start in a plain folder or a Git repository. Run `horsemen check` to find children the master tracks or fails to ignore. [Workspace commands](.horsemen/FEATURES.md#start-a-workspace)
- Read the latest day, follow proof to a feature, and find its editable original. [Viewer](.horsemen/FEATURES.md#viewer)
- Preview v2 migration before editing any child. FEATURES replaces USAGE. BINARY tracks originals. DESIGN includes taste. Record checks cover links, tools and asset freshness instead of word counts. [Migration](.horsemen/FEATURES.md#migrate-a-product)
- The roll-up shows only a day's five fields. Text after them, such as `### Open work` or `**Details:**`, no longer runs into the Proof cell. [Workspace commands](.horsemen/FEATURES.md#start-a-workspace)
- The viewer's Diary shows a section such as `### Open work` under its day with its own heading and list. Before, it ran into the proof line. [Viewer](.horsemen/FEATURES.md#viewer)
- The viewer's Diary shows a day with several outcomes as a list. Before, it joined them into one long heading. A notice about a repository now names it. [Viewer](.horsemen/FEATURES.md#viewer)
- The hosted viewer leaves out a fork or a mirror that names another owner, without a notice. When GitHub rejects the public-read token, public links read without it. [Limits](worker/README.md#limits)
- Sign-in to the hosted viewer survives one failed request to GitHub. If sign-in still fails, the page names the step and GitHub's status. [Viewer](.horsemen/FEATURES.md#viewer)
- `horsemen check` stops warning about a linked master `AGENTS.md` once the linked file holds the Horsemen block. [Workspace commands](.horsemen/FEATURES.md#start-a-workspace)
- List personal checkouts under `"external"` in the workspace index. `horsemen check` skips them instead of reporting another owner. [Workspace commands](.horsemen/FEATURES.md#start-a-workspace)
- Sign-in and the first-visit loading screen open on a wallpaper of four riders at golden hour. Each workspace header shows red, blue and yellow light over a dark mesa. [Viewer](.horsemen/FEATURES.md#viewer)
- The hosted viewer shows your last workspace list at once and checks GitHub in the background. It reads again only repositories with a new push. A reload took 26 s and 215 GitHub requests for 16 products; now it makes none for unchanged repositories. A first visit reads 5 repositories per GitHub request, in parallel, instead of 3 requests each. A return visit loads scripts and styles from the browser cache until the next deploy. [Viewer](.horsemen/FEATURES.md#viewer)
- The v3 viewer is read-only. Edit records in the child checkout. The old canvas editor, catch-up overlay, per-repo commands and the canvas MCP server are retired. [Owner decisions](.horsemen/DECISIONS.md)

The hosted viewer has run this version since 2026-12-24. There is no tagged release yet. [Earlier plans and backlog](https://github.com/forsvn-labs/horsemen/blob/dec46420d46212a2570506b92643a98ce6d18e1e/PROGRESS.md#backlog)

## 2026-12-07

- Open a shipped feature or its instructions directly from Progress or Daily changes. [PR #75](https://github.com/forsvn-labs/horsemen/pull/75) · [Try it](.horsemen/FEATURES.md#try-a-shipped-change).

- DESIGN.md holds production rules and evidence-backed taste. Legacy TASTE.md remains readable during migration. [PR #75](https://github.com/forsvn-labs/horsemen/pull/75) · [Try it](.horsemen/FEATURES.md#design-and-taste).

- Operators can find each shipped feature, its entry point and proof in Usage, and trace tools, credentials and decisions through Anatomy. [Skill and records](https://github.com/forsvn-labs/horsemen/commit/2bf836655349e47124c057a5598466bf344054e5) · [Try it](.horsemen/FEATURES.md#agent-skill).

## 2026-12-06

- Local verification runs independent tests in parallel. CI caches setup and checks the merge queue. Contributors can enable the pre-push check. [Test runner](https://github.com/forsvn-labs/horsemen/pull/70) · [CI and hook](https://github.com/forsvn-labs/horsemen/pull/72).
- The Worker lock pins ws 8.23.1. The wheel build uses setuptools 78.1.1 through 84.x. The pre-push check clears inherited Git settings for isolated tests. [Worker lock](https://github.com/forsvn-labs/horsemen/pull/73) · [Build and hook](https://github.com/forsvn-labs/horsemen/pull/74).

## 2026-12-05

- Home shows what changed since your last visit: a change note under each record card, and a rail with what waits on you, the decisions, and one line for everything else. Choose the starting point with Since; it moves only when you select Mark caught up. DECISIONS.md is an optional fifth record. [PR #68](https://github.com/forsvn-labs/horsemen/pull/68) · [Try it](https://horsemen.forsvn.com/forsvn-labs/horsemen).

## 2026-12-04

- TASTE.md joins DESIGN.md as an optional design record, and the viewer shows a Taste card. [PR #66](https://github.com/forsvn-labs/horsemen/pull/66) · [Try it](.horsemen/FEATURES.md#design-and-taste).

## 2026-12-02

- ANATOMY shows how parts connect in a Mermaid diagram and lists major versions. Diagrams and other code blocks do not count against the word budget. [PR #65](https://github.com/forsvn-labs/horsemen/pull/65) · [Try it](.horsemen/ANATOMY.md#how-it-connects).

- Horsemen v2 keeps four lean records (VISION, USAGE, PROGRESS, ANATOMY) with no BRAIN and no hooks. [PR #64](https://github.com/forsvn-labs/horsemen/pull/64) · [Try it](.horsemen/FEATURES.md#start).

- `horsemen check` accepts records dated today in any time zone, so an update made east of UTC no longer fails CI. [PR #63](https://github.com/forsvn-labs/horsemen/pull/63) · [Try it](.horsemen/FEATURES.md#cli).

- Sign in once with GitHub to read and save canvases. There is no separate editor app to install. [PR #50](https://github.com/forsvn-labs/horsemen/pull/50) · [Try it](https://github.com/forsvn-labs/horsemen/blob/db435c6c9d64ddf67403c95d80417599b9b8d1a8/web/README.md#edit-a-canvas-hosted).

## 2026-12-01

- Page controls and text stay in place when you move between records. Arrow keys scroll a long subtitle while it has focus. [PR #62](https://github.com/forsvn-labs/horsemen/pull/62) · [Try it](https://horsemen.forsvn.com/forsvn-labs/horsemen?record=progress).

- Open readable canvas cards with one click. Page and record controls stay fixed while the document scrolls. Related files show loading feedback and reopen from memory. [PR #61](https://github.com/forsvn-labs/horsemen/pull/61).

- Scan operator priorities on Home, see component connections on the Anatomy canvas, search record headings with Jump, and continue to the next named page at the end of a passage. [PR #60](https://github.com/forsvn-labs/horsemen/pull/60).

- Follow a related file and use Back or a breadcrumb to resume reading where you left off. Phone page controls now fit on one row. [PR #59](https://github.com/forsvn-labs/horsemen/pull/59).

- Jump opens faster in large workspaces. Press Arrow Up from the first result to reach the last without loading the full list. Search across all results, use Clear to start again, or tap Close on a phone. [PR #58](https://github.com/forsvn-labs/horsemen/pull/58).

- Follow related files from the reader, choose the reading width, column alignment, and tab position, or click outside to close. Drag a card to the canvas edge to pan. Use Add account in the hosted account menu to choose another GitHub identity. [PR #57](https://github.com/forsvn-labs/horsemen/pull/57).

- Browse themes with the arrow keys. The gallery uses the current theme’s fonts until you select another theme. Escape closes Jump after a search. [PR #56](https://github.com/forsvn-labs/horsemen/pull/56).

## 2026-11-28

- Open Anatomy to read how the system works and how to test it. The old Structure commands and viewer links still work. [PR #53](https://github.com/forsvn-labs/horsemen/pull/53).

## 2026-11-24

- Open Daily changes for the next action and the latest project update. Expand a date to read older changes. In the reader, Next page stays in the current record and Next record opens the following record. [Release record](https://github.com/forsvn-labs/horsemen/commit/9f2bb731e8be35a211d3b4600f2b768fade92d90)

## 2026-11-21

- Horsemen moved to [forsvn-labs/horsemen](https://github.com/forsvn-labs/horsemen). The old address redirects. Install with `npx skills add forsvn-labs/horsemen --skill horsemen`.

- Read records by page, fold headings, and follow canvas connectors. Preview working files from localhost or paste a Drive or media link into the hosted editor. [Session workspace release](https://github.com/forsvn-labs/horsemen/pull/51).

- Refresh the Horsemen skill for shorter updates. Progress starts with the next action. Each changelog bullet says what people can now do or what works again.

- Fixed the Editorial theme: the paper grain behind the canvas now loads on horsemen.forsvn.com. It was an inline image that the content security policy blocked. [PR #47](https://github.com/forsvn-labs/horsemen/pull/47).

## 2026-11-20

- When the default branch is protected, a canvas save goes to the branch `horsemen/canvas`, and the edit bar links a pull request. Before, the save failed. [PR #44](https://github.com/forsvn-labs/horsemen/pull/44).

- In canvas edit mode, drop or paste an image, a CSV or TSV table, or a web address. One save is one commit with the canvas file and its new files in `.horsemen/media/`; a public repository asks for confirmation first. [PR #45](https://github.com/forsvn-labs/horsemen/pull/45).

- New app icon and favicon, Junction: four connected tiles for the core records. [PR #43](https://github.com/forsvn-labs/horsemen/pull/43).

- People can edit canvases on horsemen.forsvn.com and save each change as one commit by them, through a second, optional GitHub App, Horsemen Editor. Reading still needs only the viewer app. [Hosted viewer](worker/README.md). [PR #41](https://github.com/forsvn-labs/horsemen/pull/41).

- Canvas link cards for YouTube, Vimeo, Loom, Figma, and Google Docs, Sheets, and Slides load a sandboxed player after a click; nothing loads before. CSV and TSV files on a canvas show as tables. The content security policy allows frames from these five player origins only. [PR #39](https://github.com/forsvn-labs/horsemen/pull/39).

- The Stop hook blocks only when it finds new record drift, and then asks the agent to end with its full task report again. Before, it blocked at every stop, and hosts that show only the last turn hid the task report. [PR #38](https://github.com/forsvn-labs/horsemen/pull/38).

- `hooks install --pointer` selects a short session start for agents: the next action and the gates in 700 characters or less. The Stop hook now reports a canvas that the session broke and canvas files that are not pushed. Refresh your installation to get it. Hooks (removed in v2). [PR #37](https://github.com/forsvn-labs/horsemen/pull/37).

## 2026-11-19

- Agents can read and change canvases with few tokens. `horsemen show` prints an index, a section, or a canvas outline, and `horsemen canvas apply` checks and writes a canvas file. `horsemen mcp install` gives Claude Code and Codex the same two tools, `read` and `canvas_edit`, through a local server. Refresh your installation to get it. Canvas guide (removed in v2). [PR #32](https://github.com/forsvn-labs/horsemen/pull/32).

- The viewer shows canvas files (`.horsemen/canvas/*.canvas`): boards in the sidebar, and notes, images, link cards, groups, and connectors on the canvas of a record. A file that is not valid shows a message and the generated canvas. Read-only. See the [roadmap board of this project](https://horsemen.forsvn.com/forsvn-labs/horsemen?canvas=roadmap). [PR #33](https://github.com/forsvn-labs/horsemen/pull/33).

- Each record now opens as a canvas. The sidebar has a project switcher and a list of canvases; each section of a record is a card, and a card opens the reading view at that section. Links such as `horsemen.forsvn.com/owner/repo?canvas=progress&node=s-shipped` open one canvas at one card. [Design](docs/product/canvas-workspace.md). [PR #30](https://github.com/forsvn-labs/horsemen/pull/30).

- Records now show Mermaid diagrams and charts in the colours of the active theme, with a View code toggle. A diagram that cannot be drawn shows its code and the reason. Images stored in the repository show in place when a record links to them; external images stay links. Works in the hosted viewer and the local app. [Hosted viewer](worker/README.md#how-it-works). [PR #27](https://github.com/forsvn-labs/horsemen/pull/27).

- Public repositories open without sign-in. Anyone can read the canvas at a link such as [horsemen.forsvn.com/forsvn-labs/horsemen](https://horsemen.forsvn.com/forsvn-labs/horsemen). Private repositories still need sign-in, and nothing is stored. [PR #25](https://github.com/forsvn-labs/horsemen/pull/25), [PR #26](https://github.com/forsvn-labs/horsemen/pull/26).

- Added eight style themes with a live gallery in the account menu and Jump: Engraved (default, with its six palettes), Modern, Editorial, Terminal, Swiss, Blueprint, Soft, and High contrast. Each theme has its own fonts, shapes, spacing, and colours, and loads only its own fonts. [PR #20](https://github.com/forsvn-labs/horsemen/pull/20).

- Made the workspace calm. The home shows the project list, one account menu, Jump, and Canvas or List; other tools moved to the menu, Jump, or keyboard shortcuts. Each record opens as one reading column, and Progress starts with the next action, then current work and shipped work by day. [Artifact views](docs/product/artifact-views.md). [PR #18](https://github.com/forsvn-labs/horsemen/pull/18).

- Added share links to the hosted viewer. Each project and record has a readable link, such as `horsemen.forsvn.com/owner/repo?record=progress`, and a Copy link button. People with GitHub access to the repository sign in and open the same record. Links carry no data. [PR #16](https://github.com/forsvn-labs/horsemen/pull/16).

- The Stop hook now reminds an agent to commit and push a record it changed when the change has not reached the remote default branch, so the hosted viewer shows it. Refresh your installation to get it: `npx skills add forsvn-labs/horsemen --skill horsemen`. Hooks (removed in v2). [PR #14](https://github.com/forsvn-labs/horsemen/pull/14).

- Added type sets for easier reading: Engraved (default), Modern, and System. Choose one from the theme button or Ctrl/Cmd + K. Fixed the Impeccable design audit findings for small text, focus, and phone layout. [Design audit](docs/product/design-audit.md). [PR #10](https://github.com/forsvn-labs/horsemen/pull/10).

- Made hosted reloads fast. A reload shows your projects at once from a saved list of repository names, paths, and revisions, then checks for changes in the background. The list never holds record text; sign-out removes it. [PR #9](https://github.com/forsvn-labs/horsemen/pull/9).

- Launched the hosted viewer at horsemen.forsvn.com. Sign in with GitHub, choose repositories, and read your Horsemen projects. It is read-only and stores no project data on the server. Open projects update when a new commit lands. [Setup and limits](worker/README.md). [PR #6](https://github.com/forsvn-labs/horsemen/pull/6).

- Each record type now opens in its own view. Progress groups work by day on a status board with proof links; Changelog is a release timeline; Vision, Brain, Structure, Tech stack, and README get a brief, library, map, cards, or guide. Each view has a list layout. Live on horsemen.forsvn.com and in the local app. [Artifact views](docs/product/artifact-views.md). [PR #7](https://github.com/forsvn-labs/horsemen/pull/7).

- Added a private local visual workspace: a canvas of each project's records, a peek with a layout for each record, section and record navigation, a jump field, and six themes. It runs from a source checkout and reads GitHub through the local sign-in. It is not a hosted service and has no public sharing. [Setup and limits](web/README.md). [PR #5](https://github.com/forsvn-labs/horsemen/pull/5).

## 2026-11-17

- Horsemen now edits new and changed prose before saving. It uses `no-ai-slop` when available and a bundled checklist otherwise. [Change](https://github.com/forsvn-labs/horsemen/commit/c10e093d66bd0f24a204faf8dab0f1b608e40a9f)

## 2026-11-13

- Added direct brain, vision, structure and status commands with read-only reports and explicit single-record local updates. Grouped planning tools under plan while keeping legacy command aliases. [PR #1](https://github.com/forsvn-labs/horsemen/pull/1).

- Restored the original approved cover unchanged and corrected its provenance notes.

- Added a README cover and installation through the skills.sh CLI.

- Published one public MIT project for the Horsemen agent skill and CLI.
- Shared source and version, a self-contained skill bundle, and a CLI wheel.
- One verification command tests source use, installed CLI use, and unpacked hooks.
- Preserved the existing hook entry point and read-only CLI behavior.

Source: [Horsemen](https://github.com/forsvn-labs/horsemen). This is an alpha source
publication, not a PyPI release or an update to existing global installations.
