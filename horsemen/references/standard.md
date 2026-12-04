# Writing standard

The records are read at the start of many sessions. Each word costs every
reader. Write less, and make each line count.

## The test

Before you keep a line, ask: "Would the next reader act differently without
it?" If not, delete it.

## Rules

1. **Short.** Stay in the file's word budget. Keep one idea per bullet, at
   most about 25 words. Use paragraphs only in VISION.
2. **Insight, not inventory.** Record what the code and Git cannot show:
   why, constraints, gotchas, how parts connect, and the next decision. Do
   not list files, dependencies, or functions that a reader can find in
   seconds.
3. **Draw the connections.** When a system has three or more parts, show
   `## How it connects` in ANATOMY as one Mermaid flowchart of at most about
   15 nodes. Put the path in each node label. A diagram replaces prose; do
   not also describe it in words. Fenced code blocks do not count against
   the word budget, so use them only for diagrams and commands.
4. **Major versions in the Stack.** Name each framework, runtime, and key
   service with its major version ("Next.js 15, Postgres 16"). A major
   version changes which docs and APIs apply. Exact versions belong to the
   lockfile, unless one is pinned on purpose; then say why.
5. **One owner per fact.** Each fact lives in one record. Other places link to it.
6. **Link evidence; do not paste it.** Use a PR, commit, issue, or URL. Do not
   paste test output, logs, or long command transcripts.
7. **Current state only.** Delete stale lines; do not strike them through or
   archive them in the file. Git is the archive. Keep at most 10 Shipped
   items in PROGRESS; move older ones to CHANGELOG.md, or delete them.
8. **No process noise.** No "Updated:" stamps on unchanged facts, no
   maintenance logs, no checklists that prove a review happened, no
   instructions to agents that repeat their defaults.
9. **Leave room for agents.** Give the goal, the constraint, and the reason.
   Do not script steps that a capable agent can work out.
10. **Plain words.** Use simple, active sentences and present tense. Keep
   exact names, commands, paths, and limits. Define a term once or do not
   use it.
11. **Fixed shape.** Keep the template headings so readers know where to
   look. Delete an empty section. Do not leave a placeholder.
12. **No secrets.** Name the account or vault item. Never write the value.
13. **Designs live in a canvas.** DESIGN.md and TASTE.md hold the rules;
   the originals live in Doop and ANATOMY Sources links the canvas. Never
   invent taste: each TASTE line names its source. See [design records](design.md).

## Signs of bloat

- A section that restates another record or the code.
- A table where a sentence would do.
- Hedges and qualifiers: "currently", "note that", "it is important to".
- Words such as "robust", "seamless", "comprehensive", "leverage".
- History in place of state: "previously", "was changed to", "as of".
- A file over its budget. Cut the weakest lines first; do not compress them
  into jargon.
