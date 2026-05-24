# Toast & Notification System

One toast system. Global provider. Consistent patterns for success, error, and undo.

> **Analogía:** Como las notificaciones del celular — aparecen brevemente, te dicen qué pasó, y desaparecen solas. No te obligan a hacer nada (a menos que sea urgente). Pero si hay 10 a la vez, es molesto — hay que controlar la cola.

## Setup (sonner — shadcn default)

```tsx
// app/layout.tsx — add Toaster in root layout (once)
import { Toaster } from "@/components/ui/sonner";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider>
          <QueryProvider>
            {children}
            <Toaster
              position="top-right" // Top-right is the standard position
              richColors // Better error/success colors
              closeButton // Allow manual dismiss
              toastOptions={{
                duration: 4000, // 4s default
              }}
            />
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
```

## Usage Patterns

```tsx
import { toast } from "sonner";

// ✅ Success — after mutation succeeds
toast.success("Product created");

// ✅ Error — after mutation fails
toast.error("Failed to save changes. Please try again.");

// ✅ Promise — auto loading → success/error
toast.promise(mutation.mutateAsync(data), {
  loading: "Saving...",
  success: "Product saved!",
  error: "Failed to save product",
});

// ✅ With undo — for destructive actions
toast("Item deleted", {
  action: {
    label: "Undo",
    onClick: () => undoDelete(itemId),
  },
  duration: 6000, // Longer for undo actions
});

// ✅ Custom content
toast("New message from Sarah", {
  description: "Hey, can you review the designs?",
  action: {
    label: "View",
    onClick: () => router.push("/messages"),
  },
});
```

## When to Toast

| Scenario              | Toast? | Type             | Example                           |
| --------------------- | ------ | ---------------- | --------------------------------- |
| CRUD success          | Yes    | `success`        | "Product created"                 |
| CRUD error (generic, no specific record on screen) | Yes | `error` | "Failed to save. Try again."      |
| Mutation error ON a specific visible record | **No** | — | Inline on the failed row (Retry + details) |
| Delete with undo      | Yes    | default + action | "Deleted" with Undo button        |
| Form validation error | **No** | —                | Show inline on form fields        |
| Page load error       | **No** | —                | Show error state in page          |
| Background sync       | **No** | —                | Silent, unless it fails           |
| Copy to clipboard     | Yes    | `success`        | "Link copied!"                    |
| File upload progress  | Yes    | `promise`        | Loading → "Uploaded!"             |
| Auth error (401)      | Yes    | `error`          | "Session expired. Please log in." |

**Rule:** Toast = brief confirmation of an ACTION the user took. Don't toast for things that have their own UI (form errors, page errors, loading states).

**Recoverable, record-specific errors go inline, not toast.** When a mutation on a specific visible record fails (approval on a row, save on a card), surface the failure inline next to that record with a recovery affordance (Retry / view details), not as a detached corner toast. A toast for a row-level failure forces the user to mentally re-link "which row?" and disappears before they can act. Reserve toasts for lightweight, non-recoverable confirmations. (NQU `make-workflows-visible-enough-to-trust`.)

## With React Query Mutations

```tsx
const mutation = useMutation({
  mutationFn: updateProduct,
  onSuccess: () => {
    toast.success("Product updated");
    queryClient.invalidateQueries({ queryKey: ["products"] });
  },
  onError: (error) => {
    toast.error(error.message || "Failed to update product");
  },
});

// Or use toast.promise for automatic loading/success/error:
const handleSave = (data: ProductInput) => {
  toast.promise(mutation.mutateAsync(data), {
    loading: "Saving product...",
    success: "Product saved!",
    error: (err) => err.message || "Failed to save",
  });
};
```

## Undo Pattern (Soft Delete)

```tsx
const deleteMutation = useMutation({
  mutationFn: softDeleteItem,
  onSuccess: (_, itemId) => {
    queryClient.invalidateQueries({ queryKey: ["items"] });

    toast("Item deleted", {
      action: {
        label: "Undo",
        onClick: () => {
          restoreMutation.mutate(itemId);
        },
      },
      duration: 6000,
    });
  },
});
```

## Anti-Patterns

```tsx
// ❌ BAD — toast for form validation (use inline errors)
const onSubmit = (data) => {
  if (!data.name) {
    toast.error("Name is required"); // Don't do this
    return;
  }
};

// ❌ BAD — toast for page-level errors (use error boundary)
useEffect(() => {
  if (error) toast.error("Failed to load products");
}, [error]);

// ❌ BAD — duplicate toasts (mutation error + catch toast)
try {
  await mutation.mutateAsync(data);
  toast.success("Saved!");
} catch (e) {
  toast.error("Failed"); // mutation.onError ALSO toasts — double toast
}

// ✅ GOOD — toast in ONE place (either onSuccess/onError or toast.promise)
```

## Rules

- **One Toaster in root layout** — never duplicate
- **`sonner` (shadcn default)** — don't install a second toast library. Pareto uses `components/ui/sonner.tsx` (not `@radix-ui/react-toast`).
- **Position: `top-right` always** — never `bottom-right`, `bottom-left`, `top-left`, or `top-center`. Bottom positions are blocked by mobile nav bars and cookie banners. Top-right is the web standard for transient notifications.
- **Toast for actions, not states** — no toast for form validation or page errors
- **One toast per action** — avoid double-toasting from both mutation callback and catch block
- **Undo on destructive actions** — soft delete + 6s undo window
- **`toast.promise` for async** — auto loading/success/error in one call
- **4s default, 6s for undo** — enough to read but not annoying
- See also: `async-ui-states` for page-level loading/error/empty states
- See also: `form-patterns` for inline form error display
- See also: `modal-sheet-drawer-patterns` for close-on-success pattern
