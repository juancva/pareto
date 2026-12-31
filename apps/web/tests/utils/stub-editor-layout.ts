export function stubEditorLayout() {
  window.matchMedia = () => new EventTarget() as MediaQueryList;
  Element.prototype.scrollIntoView = () => undefined;
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
}
