# DESIGN.md — production and taste

Use the [DESIGN template](templates.md#designmd) in every product. Keep
production rules and their reasons together. Fold TASTE into the optional
**Taste and rationale** section. Preserve each preference, reason, evidence
link and open question. Ask the owner before adopting a preference. Move
it into the production rules with its reason when it ships.

## Tokens and rules

Use open-format YAML front matter for name, description and production token
maps. Match canvas and CSS names. For example, `colors.brand` maps to
`--color-brand`, `rounded.md` to `--rounded-md`, `spacing.sm` to `--spacing-sm`
and `typography.body.fontSize` to `--text-body`. Keep the type role across
`--font-`, `--font-weight-`, `--leading-` and `--tracking-`.

Say what someone notices first. Give one testable rule per line for color
and contrast, type and fallbacks, layout on narrow screens, components,
states and accessibility. Include specific do's and don'ts. Link font licenses.
For text-only products, use empty token maps, explain inapplicable sections
and give rules for output, errors and interaction.

## Versions and surface map

List each shipped surface in both tables. Give it exactly one `production`
version. Use `candidate` for proposed work and `retired` for earlier versions.
Link release evidence. Link each surface to its implementation and named
canvas page, and each version to its frames through [BINARY](binary.md).

Preserve editable originals in their existing tool. Keep Doop page names
and frame IDs, live text, CSS custom properties and font licenses. Do not
move other canvases into Doop. Give ANATOMY the account alias and a Sources
link to the canvas entry. Keep style guides in sync with production tokens.
