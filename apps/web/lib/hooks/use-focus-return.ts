import { useRef } from "react";

function openerOf(focused: Element | null) {
  const menu = focused?.closest("[role=menu]")?.getAttribute("aria-labelledby");
  return menu ? document.getElementById(menu) : focused;
}

export function useFocusReturn() {
  const opener = useRef<Element | null>(null);

  return {
    rememberOpener: () => {
      opener.current = openerOf(document.activeElement);
    },
    returnToOpener: (event: Event) => {
      if (!(opener.current instanceof HTMLElement) || !opener.current.isConnected) return;
      event.preventDefault();
      opener.current.focus();
    },
  };
}
