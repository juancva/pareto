# Platform-first UI

Check existing platform components before building custom.
Adapt the look, don't reinvent the wheel.

## Lookup Order

1. **shadcn/ui + compatible registries** — core primitives (buttons, forms, dialogs, tables) + directory extensions (MagicUI, Aceternity, Origin UI, 21st.dev)
2. **Supabase UI** — platform blocks for Supabase projects (auth forms, realtime chat, file dropzone, avatar stack, infinite query)
3. **shadcnblocks** — 1429 Pro blocks: settings pages (26), dashboards (18), data tables (32), sidebars (21), onboarding (2), user profiles (12), auth (18), chart cards (42), CRUD layouts, marketing sections (hero, features, pricing). Tier 1 — auto-check always. Pro license ($149) active. CLI: `npx shadcn add @shadcnblocks/<name>`. Ref: `~/.claude/docs/shadcnblocks-reference.md`
4. **Vercel AI Elements** — 29 AI-ready components (chat bubbles, markdown renderer, code blocks). Use when adding AI features.
5. **Vercel AI SDK hooks** (`@ai-sdk/react`) — useChat, useCompletion, useObject. Pair with AI Elements.
6. **Pro libraries** — Tailwind UI, etc. Ask user before purchasing.
7. **Custom** — LAST resort. Ask user first. Must show evidence of platform search (shadcn/ui, Supabase UI, and shadcnblocks).

## Supabase UI Blocks (use before building custom)

| Block                 | Use case               |
| --------------------- | ---------------------- |
| Password-Based Auth   | Login/signup forms     |
| Social Auth           | OAuth provider buttons |
| File Dropzone         | File upload areas      |
| Current User Avatar   | User profile images    |
| Realtime Chat         | Chat features          |
| Realtime Cursors      | Collaborative editing  |
| Realtime Avatar Stack | Online presence        |
| Infinite Query Hook   | Feeds, timelines       |

## Extending Components (Without Creating Chaos)

```tsx
// GOOD: Use shadcn's variant system — one Button, multiple looks
<Button variant="default">Primary</Button>
<Button variant="outline">Secondary</Button>
<Button variant="destructive">Delete</Button>
<Button size="sm">Small</Button>

// BAD: Creating separate components
<PrimaryButton />
<SecondaryButton />
<DeleteButton />
<SmallButton />
```

### When to Create a Custom Component

```
Ask yourself:
1. Does shadcn have something similar? → Use it, customize via className
2. Is this a new variant? → Add variant to existing component
3. Is this completely unique? → Create custom, but use shadcn primitives

Custom component rules:
- Must accept className prop (composable)
- Must forward ref (works with form libraries)
- Must use project's design tokens (not hardcoded colors)
- Document with a Storybook story or usage example
```

### Preventing Component Drift

| Problem                           | Solution                                                      |
| --------------------------------- | ------------------------------------------------------------- |
| 5 different button styles         | Use variants: `variant="primary"`, `variant="ghost"`          |
| Copy-pasted component with tweaks | Extend via props/className, don't copy                        |
| Inconsistent spacing              | Use Tailwind spacing scale (p-4, gap-6), not arbitrary values |
| Hard-coded colors                 | Use CSS variables from theme (`text-primary`, `bg-muted`)     |

## Rules

- Always adapt blocks to project design system (colors, spacing, typography)
- **Auto-focus the first input** when a page, modal, or form opens:

  ```tsx
  // React Hook Form: autoFocus on first field
  <Input autoFocus {...form.register('name')} />

  // Sheet/Dialog: use onOpenAutoFocus
  <DialogContent onOpenAutoFocus={(e) => {
    e.preventDefault(); // prevent default focus, target specific input
    document.getElementById('first-input')?.focus();
  }}>
  ```

- Never use default/unstyled blocks in production
- AI agent should check Supabase UI + shadcn before proposing custom components
- **Variants over new components** — add a prop, don't create a new file
- **className must be passable** — every component accepts className for overrides
- **Theme tokens over hard-coded values** — `text-primary` not `text-blue-500`
- **One source of truth** — if Figma says "Button/Primary", code has `<Button variant="default">`

Ref: https://supabase.com/ui

## Mobile Components

On mobile (React Native + Expo), a different search order applies:

1. **react-native-reusables**: shadcn philosophy for React Native. Copy-paste primitives styled with NativeWind. Install components individually, same as shadcn on web.
2. **Expo built-ins**: Camera, FileSystem, Haptics, SecureStore, WebBrowser, AuthSession. Use before reaching for third-party native modules.
3. **Custom**: Last resort, same rule as web. Must show evidence of platform search.

### react-native-reusables

Ref: https://rnr-docs.vercel.app

- Provides the same component set as shadcn/ui (Button, Input, Card, Dialog, etc.) but for React Native.
- Uses NativeWind for styling (Tailwind classes compile to RN styles).
- Install copy-paste style, same as shadcn: copy the component source into `apps/mobile/components/ui/`.
- Components are read-only after installation (same `protect-prebuilt-code` rules as shadcn).
- Never share UI components between web and mobile. Each platform uses its own component library.
