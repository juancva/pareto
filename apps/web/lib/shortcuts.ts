import { useEffect } from "react";

export const SHORTCUT_OF_KEY = {
  b: "Toggle sidebar",
  k: "Reserved for the command menu",
} as const;

type ShortcutKey = keyof typeof SHORTCUT_OF_KEY;

export function describeShortcut(key: ShortcutKey) {
  const letter = key.toUpperCase();
  return {
    label: SHORTCUT_OF_KEY[key],
    ariaKeyShortcuts: `Meta+${letter} Control+${letter}`,
    keysOn: (platform: string) => (/^(Mac|iP)/.test(platform) ? `⌘${letter}` : `Ctrl+${letter}`),
  };
}

const KEEPS_ITS_KEYS = "[role=dialog], [role=alertdialog], [data-slot=rich-text-editor]";

function keepFromTheApp(event: KeyboardEvent) {
  const isShortcut = (event.metaKey || event.ctrlKey) && event.key in SHORTCUT_OF_KEY;
  const isInside = event.target instanceof Element && event.target.closest(KEEPS_ITS_KEYS);
  if (isShortcut && isInside) event.stopPropagation();
}

export function useShortcutScope() {
  useEffect(() => {
    document.addEventListener("keydown", keepFromTheApp);
    return () => document.removeEventListener("keydown", keepFromTheApp);
  }, []);
}
