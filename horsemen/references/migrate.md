# Migrate old records

Old projects can have BRAIN.md, STRUCTURE.md, TECHSTACK.md, STATUS.md,
long PROGRESS logs, and a README that holds usage. Convert them in one pass.

1. **BRAIN.md**: move useful source links and access routes to ANATOMY
   Sources. Preserve discussions, reasons and open choices in DECISIONS when
   relevant. Route proposed work to Backlog or Next according to its actual
   commitment. Remove the old file after its useful links have a home.
2. **STRUCTURE.md, TECHSTACK.md**: merge code areas, direct tools, services
   and scripts into ANATOMY. Keep their roles, major versions and setup
   links. Preserve detailed inventories behind named links. Verify connections
   against the code and draw the main path in Mermaid. Remove the replaced files.
3. **STATUS.md**: rename it to PROGRESS.md and apply the template.
4. **PROGRESS.md**: keep the next action, Shipping, Next, Backlog, and the
   last 10 Shipped items, one line each. Move older Shipped items to
   CHANGELOG.md with their dates and proof. Recover shipped outcomes from old
   logs before dropping routine updates. Link the archive from PROGRESS.
5. **USAGE.md**: build it from the README's usage parts and from the
   features available in the product. Preserve working examples and visual
   proof. Leave the README as a short front door that
   links to USAGE.
6. **VISION.md**: cut it to the budget without changing the owner's intent.
   If a cut changes meaning, ask the owner.
7. **AGENTS.md or CLAUDE.md**: replace links to BRAIN, STRUCTURE, or
   TECHSTACK with links to the four records. Remove instructions that only
   existed to maintain the old records.
8. **BRAND.md, CREATIVE-DIRECTION.md, a separate design repo**: move tokens
   and rules to DESIGN.md and evidence-backed taste to TASTE.md. Move the
   design files to the product's Doop canvas, link it in ANATOMY Sources,
   and archive the design repo. See [design records](design.md).
9. Run `horsemen check`. Commit with the message "Migrate records to Horsemen v2".

Do not create a substitute for BRAIN. Do not keep redirect stubs unless a
live external link needs one.
