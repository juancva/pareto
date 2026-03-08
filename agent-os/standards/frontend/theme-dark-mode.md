# Theme & Dark Mode

CSS variables + next-themes + shadcn. System preference by default, user override persisted.

> **Analogía:** Como las luces de una casa inteligente — se ajustan automáticamente al horario (system preference), pero si tú quieres cambiarlas manual, tu preferencia se recuerda hasta que la cambies de nuevo.

## Setup (shadcn + next-themes)

```tsx
// app/layout.tsx — wrap in ThemeProvider
import { ThemeProvider } from 'next-themes';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>  {/* Required to avoid mismatch */}
      <body>
        <ThemeProvider
          attribute="class"       // Adds "dark" class to <html>
          defaultTheme="system"   // Respect OS preference
          enableSystem            // Watch for OS changes
          disableTransitionOnChange  // Prevent flash during toggle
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
"use client"
import { useTheme } from 'next-themes';
import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      aria-label="Toggle theme"
    >
      <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
      <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
    </Button>
  );
}
```

## CSS Variables Pattern (shadcn Default)

```css
/* globals.css — shadcn generates this */
@layer base {
  :root {
    --background: 0 0% 100%;
    --foreground: 0 0% 3.9%;
    --primary: 0 0% 9%;
    --primary-foreground: 0 0% 98%;
    --destructive: 0 84.2% 60.2%;
    --muted: 0 0% 96.1%;
    --border: 0 0% 89.8%;
    /* ... */
  }

  .dark {
    --background: 0 0% 3.9%;
    --foreground: 0 0% 98%;
    --primary: 0 0% 98%;
    --primary-foreground: 0 0% 9%;
    --destructive: 0 62.8% 30.6%;
    --muted: 0 0% 14.9%;
    --border: 0 0% 14.9%;
    /* ... */
  }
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

| Use case | Tailwind class | What it does |
|----------|---------------|-------------|
| Page background | `bg-background` | White / dark gray |
| Primary text | `text-foreground` | Black / white |
| Secondary text | `text-muted-foreground` | Gray (adapts) |
| Cards | `bg-card` | Slightly different from background |
| Borders | `border-border` | Subtle line (adapts) |
| Primary action | `bg-primary text-primary-foreground` | Brand color |
| Destructive | `bg-destructive text-destructive-foreground` | Red (adapts) |
| Input fields | `bg-input` | Input background |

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
