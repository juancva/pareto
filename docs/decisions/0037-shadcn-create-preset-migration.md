---
TITLE: "ADR-0037: Migrate shadcn/ui to Create/Presets System (OKLCH)"
STATUS: accepted
DATE: 2026-03-29
AI_CONTEXT: "Design system migration from legacy new-york/HSL to create/presets/OKLCH format"
TECH: [nextjs, frontend]
DECISION_MAKERS: ["Juan Camilo"]
---

# ADR-0037: Migrate shadcn/ui to Create/Presets System (OKLCH)

## Status

Accepted

## Context

Blueprint uses shadcn/ui in legacy format: `"style": "new-york"`, HSL CSS variables with `hsl()` wrappers in `@theme {}`. The shadcn CLI v4 (Dec 2025, updated March 2026) introduced a new "create" system with:

- 5 visual styles (Vega, Nova, Maia, Lyra, Mira) replacing Default/New York
- OKLCH color format replacing HSL (perceptually uniform, better for dark mode)
- `@theme inline {}` replacing `@theme {}` (required for dark mode variable tracking)
- Shareable preset codes for reproducible design system configs
- First-class font registry

Blueprint has 27 components. Migration cost is minimal now but grows with every component added. Phase 4A (sidebar, breadcrumb, account page) should install components in the new format.

## Decision

Migrate to the create/presets system with these parameters:

| Parameter    | Value              | Reasoning                                                                            |
| ------------ | ------------------ | ------------------------------------------------------------------------------------ |
| Style        | `radix-vega`       | Direct equivalent of `new-york`, most fork-neutral                                   |
| Base color   | `stone`            | Preset b1Z5tkzpI resolves to stone (warm neutral). User confirmed visual preference. |
| Font         | `geist`            | Already installed, Vercel ecosystem default                                          |
| Icon library | `lucide`           | Standard, no reason to change                                                        |
| Radius       | medium (0.5rem)    | Vega default, most versatile                                                         |
| Color format | OKLCH              | Current standard, better perceptual uniformity                                       |
| @theme       | `@theme inline {}` | Required for correct dark mode variable tracking                                     |

**Two preset codes stored for documentation:**

- Default (blue accent): `b1Z5tkzpI`
- Alternative (neutral gray/black): `bIkeymG`

**Migration approach:** Two-phase (not one `init --preset` overwrite):

1. Update `components.json` style, re-add all 27 components with `--overwrite`
2. Manually migrate `globals.css` from HSL to OKLCH, preserving custom tokens

## Alternatives Considered

1. **Single `init --preset` overwrite**: Simpler but loses custom tokens (--success, --warning from ADR-0030). Rejected because manual re-addition is error-prone.
2. **Stay on HSL**: Valid but increasingly divergent from shadcn ecosystem. All new examples, docs, and community registries use OKLCH.
3. **Switch to Base UI primitives**: Already evaluated and deferred in ADR-0036. Radix stays.

## Consequences

- All 27 `components/ui/*.tsx` files rewritten by CLI (spacing/structure may change slightly)
- `globals.css` moves from HSL bare values to `oklch()` values
- `@theme {}` becomes `@theme inline {}`
- Custom tokens (success, warning) manually converted to OKLCH
- Preset code stored in CLAUDE.md for forks: `pnpm dlx shadcn@latest init --preset b1Z5tkzpI`
- Future component installs automatically use the new format

## References

- ADR-0030: Success/Warning Semantic Tokens (must be preserved)
- ADR-0036: Stay Radix, Defer Base UI (Radix confirmed)
- [shadcn CLI v4 changelog](https://ui.shadcn.com/docs/changelog)
- [Preset encoding system](https://shadcnstudio.com/blog/how-shadcn-ui-presets-work)
