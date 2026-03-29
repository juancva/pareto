---
TITLE: Fork Onboarding - Brand Setup Guide
AI_CONTEXT: Load when a new project forks Blueprint and needs to customize the design system with brand colors, fonts, and visual identity.
DEPENDENCIES:
  - ./README.md
  - ./tokens-and-theming.md
TECH: [frontend, domain]
---

# Fork Onboarding: Brand Setup

> Last updated: 2026-03-25
> Status: Manual guide. Automated wizard planned for Phase 2C.

## Quick Start (5 minutes)

When you fork Blueprint, the design system ships with a neutral (grayscale) palette. To apply your brand:

### Step 1: Choose Your Colors

Use [shadcn/create](https://ui.shadcn.com/create) to preview color combinations visually. Pick a preset (Vega, Nova, Maia, Lyra, Mira) as your starting point, then customize.

Alternatively, pick your brand's primary color and use a tool like [oklch.com](https://oklch.com) to generate the token values.

### Step 2: Update Token Values

Edit `app/globals.css`. Replace the token values in `:root` (light mode) and `.dark` (dark mode):

**Minimum tokens to change for brand identity:**

| Token                  | What it affects                                |
| ---------------------- | ---------------------------------------------- |
| `--primary`            | Primary buttons, badges, selected states, CTAs |
| `--primary-foreground` | Text on primary surfaces                       |
| `--accent`             | Hover states, interactive highlights           |
| `--accent-foreground`  | Text on accent surfaces                        |

**Optional but recommended:**

| Token                           | What it affects                                          |
| ------------------------------- | -------------------------------------------------------- |
| `--radius`                      | Global corner roundness (0 = sharp, 1rem = very rounded) |
| `--chart-1` through `--chart-5` | Data visualization colors                                |

**Leave unchanged (unless specific brand requirements):**

`--background`, `--foreground`, `--card`, `--muted`, `--secondary`, `--border`, `--input`, `--ring`, `--destructive`. These are UI chrome colors that work well as neutral regardless of brand.

### Step 3: Choose Your Font

Edit `app/layout.tsx`. Replace the Geist Sans import:

```tsx
// Current
import { Geist } from "next/font/google";
const defaultFont = Geist({ subsets: ["latin"] });

// Example: Switch to Inter
import { Inter } from "next/font/google";
const defaultFont = Inter({ subsets: ["latin"] });
```

**Popular font choices:**

- **Geist Sans** (default): modern, clean, slightly geometric
- **Inter**: the "safe" professional choice, excellent readability
- **Plus Jakarta Sans**: friendly, slightly rounded
- **DM Sans**: geometric, compact
- **System font stack**: fastest load, platform-native feel

The new shadcn/ui system supports separate heading and body fonts. To use this, define two font instances and apply the heading font to `h1`-`h6` elements via CSS.

### Step 4: Update App Name and Logo

- `app/layout.tsx`: update `metadata.title` and `metadata.description`
- Replace logo SVG/images in `components/` or `public/`
- Update `public/favicon.ico` and OG images

## Token Format Note

Blueprint uses **OKLCH** format for token values with `@theme inline {}`:

```css
--primary: oklch(0.205 0 0); /* lightness chroma hue */
```

OKLCH values store the full color string, so Tailwind references them directly as `var(--primary)` (no wrapper function needed). Older projects may use HSL format (`0 0% 9%`) with `hsl(var(--primary))` wrapping. Both formats work, but OKLCH is the current shadcn/ui standard and what Blueprint ships with.

## Preset Consideration

If starting a fresh fork and wanting the full new shadcn/ui experience:

1. Go to [ui.shadcn.com/create](https://ui.shadcn.com/create)
2. Choose your preset (Vega = general, Nova = compact, Maia = soft, Lyra = sharp, Mira = dense)
3. Customize colors, fonts, radius
4. Copy the generated `globals.css` tokens into your fork
5. Update `components.json` style field to match (e.g., `"radix-nova"`)
6. Reinstall components: `pnpm dlx shadcn@latest add --all --overwrite`

This is more work than just changing token values, but gives you the full modern setup.

## Phase 2C: Automated Brand Setup

The onboarding wizard (Phase 2C, task 2C-1) will automate this process:

- Primary color picker with live preview
- Font selection (heading + body, separate)
- Radius adjustment
- Logo upload
- App name configuration
- Generate and apply the updated `globals.css`

See [roadmap-ideas.md](../product/roadmap-ideas.md) for details.
