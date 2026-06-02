# Theme & Dark Mode

CSS variables + next-themes + shadcn. System preference by default, user override persisted.

> **Analogía:** Como las luces de una casa inteligente — se ajustan automáticamente al horario (system preference), pero si tú quieres cambiarlas manual, tu preferencia se recuerda hasta que la cambies de nuevo.

## Setup (shadcn + next-themes)

```tsx
// app/layout.tsx — wrap in ThemeProvider
import { ThemeProvider } from "next-themes";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      {" "}
      {/* Required to avoid mismatch */}
      <body>
        <ThemeProvider
          attribute="class" // Adds "dark" class to <html>
          defaultTheme="system" // Respect OS preference
          enableSystem // Watch for OS changes
          disableTransitionOnChange // Prevent flash during toggle
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
```

## Theme Toggle Component

```tsx
"use client";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      aria-label="Toggle theme"
    >
      <Sun className="h-4 w-4 scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90" />
      <Moon className="absolute h-4 w-4 scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0" />
    </Button>
  );
}
```

## CSS Variables Pattern (shadcn radix-vega + OKLCH)

```css
/* globals.css — Tailwind v4 uses @theme inline + CSS variables (no @layer base) */
:root {
  --background: oklch(1 0 0);
  --foreground: oklch(0.145 0.004 49.25);
  --primary: oklch(0.216 0.006 56.04);
  --primary-foreground: oklch(0.985 0 0);
  --destructive: oklch(0.577 0.245 27.33);
  --muted: oklch(0.97 0.001 106.42);
  --border: oklch(0.923 0.003 48.72);
  /* ... */
}

.dark {
  --background: oklch(0.145 0.004 49.25);
  --foreground: oklch(0.985 0 0);
  --primary: oklch(0.985 0 0);
  --primary-foreground: oklch(0.216 0.006 56.04);
  --destructive: oklch(0.396 0.141 25.72);
  --muted: oklch(0.216 0.006 56.04);
  --border: oklch(0.216 0.006 56.04);
  /* ... */
}

/* Tailwind v4: register tokens for utility class generation */
@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  /* ... */
}
```

**Rule:** Always use `bg-background`, `text-foreground`, `border-border` etc. Never hardcode colors like `bg-white` or `text-black`.

## Color Usage Rules

```tsx
// ❌ BAD — breaks in dark mode
<div className="bg-white text-black border-gray-200">

// ✅ GOOD — uses CSS variables (auto-adapts)
<div className="bg-background text-foreground border-border">

// ❌ BAD — hardcoded color
<span className="text-gray-500">Secondary text</span>

// ✅ GOOD — semantic token
<span className="text-muted-foreground">Secondary text</span>
```

### Semantic Color Map

| Use case        | Tailwind class                               | What it does                       |
| --------------- | -------------------------------------------- | ---------------------------------- |
| Page background | `bg-background`                              | White / dark gray                  |
| Primary text    | `text-foreground`                            | Black / white                      |
| Secondary text  | `text-muted-foreground`                      | Gray (adapts)                      |
| Cards           | `bg-card`                                    | Slightly different from background |
| Borders         | `border-border`                              | Subtle line (adapts)               |
| Primary action  | `bg-primary text-primary-foreground`         | Brand color                        |
| Destructive     | `bg-destructive text-destructive-foreground` | Red (adapts)                       |
| Input fields    | `bg-input`                                   | Input background                   |

## Avoiding Flash of Wrong Theme

```tsx
// 1. suppressHydrationWarning on <html> (already in setup above)
<html lang="en" suppressHydrationWarning>

// 2. Don't conditionally render based on theme during SSR
// ❌ BAD — causes hydration mismatch
const { theme } = useTheme();
return theme === 'dark' ? <DarkLogo /> : <LightLogo />;

// ✅ GOOD — use CSS to handle it
<img src="/logo-light.svg" className="dark:hidden" />
<img src="/logo-dark.svg" className="hidden dark:block" />
```

## Mounted gate (the valid escape hatch)

CSS `dark:` classes are the default and cover most cases. But two cases genuinely need a client-side mount gate, NOT a conditional theme render and NOT `suppressHydrationWarning` alone:

1. A component that must READ `useTheme()` to render its markup (not just swap colors via CSS), e.g. a switcher showing the current theme name.
2. A client component inside a streamed `<Suspense>` boundary where the prefetched cache does not reliably reach the SSR render, so server and client first-render differ.

For these, render nothing (or a skeleton) until mounted. `useState(false)` + `useEffect(() => setMounted(true), [])` makes the server and client first render identical, then reveals the real UI on the client.

```tsx
"use client";
const [mounted, setMounted] = useState(false);
// eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot mount flag for SSR hydration
useEffect(() => setMounted(true), []);

if (!mounted) return <Skeleton className="h-9 w-9" />; // server + client agree
return <ThemeAwareUI />; // client-only, no mismatch
```

Reference uses: `apps/web/components/theme-switcher.tsx`, `apps/web/components/account/appearance-settings.tsx` (theme-read), `apps/web/components/account/profile-form.tsx` (streamed Suspense).

This is the ONLY sanctioned use of `setState` in an effect for this purpose. It is not a license to conditionally render by theme everywhere: reach for `dark:` classes first; use the gate only for the two cases above.

## Images That Adapt

```tsx
// For logos/icons that need different versions:
<img src="/logo-light.svg" className="dark:hidden" alt="Logo" />
<img src="/logo-dark.svg" className="hidden dark:block" alt="Logo" />

// For decorative images that need opacity adjustment:
<img src="/hero.jpg" className="dark:opacity-80" alt="" />
```

## Rules

- **`next-themes` with `attribute="class"`** — standard for shadcn projects
- **`defaultTheme="system"`** — respect OS preference, don't assume light
- **`suppressHydrationWarning`** — required on `<html>` to avoid SSR mismatch
- **CSS variables only** — never `bg-white`, always `bg-background`
- **No conditional render for theme** — use `dark:` CSS classes instead
- **ThemeToggle in header/nav** — always accessible, always visible
- See also: `platform-first-ui` for using shadcn component variants
- See also: `accessibility-baseline` for contrast ratios (4.5:1 minimum)
- See also: `nextjs-app-router-conventions` for root layout setup
