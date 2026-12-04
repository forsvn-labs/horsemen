# Proposal: Horsemen as the catch-up surface

Status: approved by the owner 2026-12-05. Home is Option C (map + change
overlay); one project per view. DECISIONS.md and the five signal rules are
in scope. Slice 1 is built: DECISIONS.md, the readers, the signal rules,
and the Home overlay. The CLI command, the MCP tool, the portfolio view, and
model-written summaries are not built.

## The job

A person opens a project after hours or weeks away. Agents and people made many
changes. In five minutes the person must know:

1. Where the product is going (direction).
2. What is true now (state).
3. What changed since they last looked, and who did it, person or agent.
4. Which decisions were made, why, and where the discussion lives.
5. What waits on them.

Today Horsemen answers 1 and 2 well. It answers 3, 4 and 5 badly. The records
remove history on purpose ("Git keeps the history"), so the reader must dig
through Git, pull requests, agent threads and Drive to rebuild the story.
Example: this repository changed 52 times in the week before this proposal.
No surface tells the owner which five of those changes matter.

## Principle: write less, derive more

Do not add logs to the records. Agents will not keep them short, and a long log
is the problem Horsemen exists to solve. Instead:

- People and agents **write** only facts that the code and Git cannot show:
  direction, current state, and decisions with their reasons.
- Horsemen **derives** everything that has a timestamp: what changed, who
  changed it, what shipped, and what is new since the reader's last visit.

## New structure

| Layer | Source | Written or derived | Answers |
| --- | --- | --- | --- |
| Direction | VISION.md | Written by the owner | Where is it going? |
| State | PROGRESS, USAGE, ANATOMY | Written by agents from evidence | What is true now? |
| Decisions | **DECISIONS.md (new)** | Written when a decision is made | Why is it this way? Where was it discussed? |
| Changes | Git, pull requests, record diffs, agent attribution | **Derived** | What changed since I looked, and who did it? |
| Waiting on you | PROGRESS "Next action", open PRs that ask for review, decisions marked `Open` | **Derived** | What do I need to do? |

### DECISIONS.md (the one new record)

One line for each decision that a future reader would otherwise ask about.
Newest first. Word budget 600.

```markdown
- 2026-03-12 · Charge per project, not per seat ·
  Why: teams shared logins to avoid seats · By: Ada (owner) ·
  Discussion: [pricing RFC](docs/pricing.md), [PR #41](https://github.com/example/app/pull/41)
```

Rules:

- A decision has a date, the decision, one reason, the decider, and a link to
  the discussion (PR, RFC, thread, Doop canvas, Drive file).
- `Open` marks a decision that waits on someone. It appears in "Waiting on you".
- When a decision is replaced, the old line links to the new one and moves to
  the end. Lines older than the budget allow move to Git history.
- Decisions that now live in RFC tables, memory files and PR bodies move here
  as one line each, with a link to their original.

### Signal rules for derived changes

A change appears on the surface only if it does one of these things. Everything
else folds into one line, such as "34 other commits by 3 agents".

1. It changes a line in VISION (always first, flagged as a direction change).
2. It adds or changes a decision.
3. It ships something (a new Shipped line in PROGRESS, a release, a deploy).
4. It changes the Next action, or adds a blocker or an `Open` item.
5. It changes USAGE (what users can do) or ANATOMY Sources (where things live).

Each surfaced change shows: what changed in plain words (from the record diff),
who did it (owner, teammate, or which agent and model, from commit trailers and
PR authors), and a link to the evidence.

The folded line also names what slipped past the records, for example "34
other commits by 3 agents · 4 merged PRs not yet in PROGRESS". When the viewer
has no pull request data (local viewer, no token), it says so instead of
implying there were none.

### Order of the briefing

1. Direction changes (only when VISION changed).
2. Waiting on you.
3. Decisions.
4. Shipped and other signal changes.
5. The folded line.

Decisions render as one neutral-ink ledger. Each line carries a small tag in
the pigment of the record it governs (VISION, PROGRESS, USAGE, ANATOMY). They
are not a fifth rider card. The UI calls the USAGE record "USAGE" everywhere;
"Brain" is retired as a label.

### The "since" anchor

"Since you last looked" is per reader. The anchor is visible and editable:
Last visit, 24 hours, 7 days, 30 days, or a commit. It moves only when the
reader selects **Mark caught up**; opening the page does not move it. The
local and hosted viewers both keep it in browser storage, so the server still
stores no project data.

## How Horsemen works after the change

- **Skill**: adds one end-of-work rule: "If you made or recorded a decision,
  add one DECISIONS line with its discussion link." It adds no logging rule.
- **Agents**: sign their commits with a `Co-Authored-By` or `Agent:` trailer.
  Most hosts do this already. Horsemen reads it; it does not require it.
- **CLI**: `horsemen catchup [--since <date|commit>]` prints the briefing in the
  terminal. `horsemen check` validates DECISIONS.md.
- **MCP**: one new tool, `catchup`, so an agent can brief itself or the owner
  at the start of a session.
- **Viewer**: the home map gains a change overlay (Option C): each record card
  shows what changed since the anchor, and a change rail holds Waiting on you,
  Decisions and the folded line. A phone shows the same content as a list.

## What this proposal pushes back on

| Idea | Risk | Smaller path |
| --- | --- | --- |
| Show everything agents did | The reader drowns; it is Git log with a nicer font | Signal rules above; fold the rest |
| A summary written by a model on each visit | Cost, latency, and invented summaries of real work | Summaries come from record diffs that agents already wrote. A model summary is optional and labelled |
| Keep the canvas as the home screen | A canvas shows space, not time. Catch-up is about time | The owner chose the map (2026-12-05). The overlay and the change rail add time to it |
| Store reading state on the server | Breaks the "no project data" promise | Browser storage only |

## Owner decisions (2026-12-05)

1. DECISIONS.md: approved as the fifth record.
2. Signal rules: approved as written.
3. Scope: one project per view. No portfolio view.
4. Interface: Option C, Map + change overlay, on the
   [Horsemen Doop canvas](https://doop.design/c/-lKBXHE2cs). A and B are not built.
