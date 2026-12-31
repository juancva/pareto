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

const OPEN_LAYER =
  "[role=dialog]:not([data-mobile]), [role=alertdialog], [role=menu], [role=listbox]";
const EDITOR = "[data-slot=rich-text-editor]";

function keepFromTheApp(event: KeyboardEvent) {
  const isShortcut = (event.metaKey || event.ctrlKey) && event.key in SHORTCUT_OF_KEY;
  if (!isShortcut) return;
  const isInEditor = event.target instanceof Element && event.target.closest(EDITOR);
  if (isInEditor || document.querySelector(OPEN_LAYER)) event.stopPropagation();
}

export function useShortcutScope() {
  useEffect(() => {
    document.addEventListener("keydown", keepFromTheApp);
    return () => document.removeEventListener("keydown", keepFromTheApp);
  }, []);
}
