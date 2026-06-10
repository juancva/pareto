# Async UI States

Async data states for operations that fetch or mutate data: loading, error, empty, success.
For CSS/interaction states (hover, focus, disabled), see `interactive-states`.

Every async operation must handle 4 states. Never show a blank screen or infinite spinner.

## The 4 States

```tsx
function ResourceList() {
  const { data, isLoading, error } = useResources();

  // 1. Loading
  if (isLoading) return <Skeleton count={6} />;

  // 2. Error
  if (error) return <ErrorState message={error.message} onRetry={refetch} />;

  // 3. Empty
  if (!data?.length) return <EmptyState title="No resources yet" action={<CreateButton />} />;

  // 4. Success
  return <ResourceGrid items={data} />;
}
```

## Rules

- Use skeleton loaders (not spinners) for initial page loads. The skeleton must mirror the SHAPE of the content that lands, per state/tab (one generic skeleton across structurally different screens is the bug, not a shortcut): decision policy + construction rules in `loading-skeleton-patterns`
- Use inline spinners for button actions (submit, add to cart)
- Error states always include a retry action
- Empty states include a call-to-action when the user can create content
- Use `key` props for mutually exclusive states (prevents DOM conflicts)

## Anti-patterns

```tsx
// BAD: only handles success
return <div>{data?.map(item => <Card key={item.id} />)}</div>
// Shows blank div when loading, error, or empty

// BAD: adjacent conditionals (causes Radix portal crashes)
{isLoading && <Spinner />}
{error && <ErrorMsg />}
{data && <List items={data} />}

// GOOD: mutually exclusive with ternary or early returns
if (isLoading) return <Skeleton />;
if (error) return <ErrorState />;
if (!data?.length) return <EmptyState />;
return <List items={data} />;
```
