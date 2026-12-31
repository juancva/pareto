export const SIDEBAR_COOKIE = "sidebar_state";

const ONE_WEEK_IN_SECONDS = 60 * 60 * 24 * 7;

export function saveSidebarChoiceOverTheProvider(isOpen: boolean) {
  queueMicrotask(() => {
    document.cookie = `${SIDEBAR_COOKIE}=${isOpen}; path=/; max-age=${ONE_WEEK_IN_SECONDS}`;
  });
}
