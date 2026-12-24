import type { MouseEvent } from "react";

export function keepFocusOnPress(event: MouseEvent): void {
  const pressed = event.target instanceof Element && event.target.closest("a, button");
  if (pressed) event.preventDefault();
}
