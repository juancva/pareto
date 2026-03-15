# Component Composition: When to Split

## When to Split

| Signal | Action |
|--------|--------|
| Component > 150 lines | Split into smaller pieces |
| > 3 responsibilities (fetch + transform + render + validate) | Extract hooks/sub-components |
| Same UI pattern used 2+ places | Extract reusable component |
| > 5 primitive props | Group into object prop or compose |

## Prop Drilling Rule

```tsx
// BAD: prop drilling through 3+ levels
<Page user={user}>
  <Sidebar user={user}>
    <UserMenu user={user}>  {/* 3 levels deep = too much */}

// GOOD: Context or composition
<UserProvider value={user}>
  <Page>
    <Sidebar>
      <UserMenu />  {/* reads from context */}

// ALSO GOOD: composition pattern (children)
<Page>
  <Sidebar>
    <UserMenu user={user} />  {/* passed directly, no drilling */}
```

- Prop drilling OK for 1-2 levels
- At 3+ levels → use Context, composition, or restructure

## Rules

- No business logic in presentational components
- Container fetches data + handles states → passes clean props to UI
- If a component does fetch + transform + render → split container from presentational
- Shared components go in `src/components/`, feature-specific stay in `src/features/[name]/components/`
- See also: `useEffect-discipline` for when hooks need extraction from components
- See also: `react-anti-patterns` for common AI-generated component bugs
