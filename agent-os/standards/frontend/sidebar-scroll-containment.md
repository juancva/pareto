---
domain: frontend
name: sidebar-scroll-containment
description: Sidebar layouts must use viewport-height containment so only the main content scrolls, not the sidebar.
applies_to: [nextjs, react]
---

# Sidebar Scroll Containment

## Rule

In sidebar layouts, the sidebar MUST stay fixed in place while only the main content area scrolls. The page must never grow beyond the viewport height.

## Pattern

```tsx
// Layout wrapper: constrain to viewport, prevent outer scroll
<SidebarProvider className="h-svh !min-h-0 overflow-hidden">
  <AppSidebar />
  <SidebarInset className="overflow-hidden">
    <SiteHeader />
    <main id="main-content" className="min-w-0 flex-1 overflow-y-auto">
      {children}
    </main>
  </SidebarInset>
</SidebarProvider>
```

## Why

shadcn's `SidebarProvider` defaults to `min-h-svh`, which allows the entire page (sidebar + content) to grow beyond the viewport. When content exceeds the viewport, the sidebar scrolls away with the page, leaving blank space on the left.

## Gotcha: scrollToTop targeting

When the main content area is the scroll container (not `window`), any `scrollToTop()` utility must target `#main-content` (or the actual scroll container), not `window.scrollTo()` or `[data-sidebar-inset]`.

```tsx
// CORRECT
const main = document.getElementById("main-content");
if (main) main.scrollTo({ top: 0, behavior: "smooth" });

// WRONG (scrolls nothing when overflow is on main, not window)
window.scrollTo({ top: 0, behavior: "smooth" });
```

## Builder checklist

When creating or modifying sidebar layouts:

1. Verify the outermost wrapper has `h-svh overflow-hidden` (not `min-h-svh`)
2. Verify `<main>` has `overflow-y-auto`
3. Verify `scrollToTop()` targets the actual scroll container
4. Test with content taller than viewport to confirm sidebar stays fixed

## Reviewer checklist

When reviewing sidebar layouts, flag:

- `min-h-svh` without `h-svh` on the sidebar wrapper
- Missing `overflow-y-auto` on the main content area
- `window.scrollTo()` in components rendered inside a sidebar layout
