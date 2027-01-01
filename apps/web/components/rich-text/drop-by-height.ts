import { Plugin } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

import { placesOf } from "@/components/rich-text/single-block";

interface Gap {
  place: number;
  top: number;
}

function gapAt(view: EditorView, height: number): Gap {
  let gap: Gap | null = null;
  let bottom = 0;
  view.state.doc.forEach((_node, place) => {
    const element = view.nodeDOM(place);
    if (gap || !(element instanceof HTMLElement)) return;
    const box = element.getBoundingClientRect();
    if (height < (box.top + box.bottom) / 2) gap = { place, top: box.top };
    bottom = box.bottom;
  });
  return gap ?? { place: view.state.doc.content.size, top: bottom };
}

export function moveBlock(view: EditorView, from: number, to: number) {
  const { doc, tr } = view.state;
  const block = doc.nodeAt(from);
  if (!block) return;
  const end = from + block.nodeSize;
  if (to >= from && to <= end) return;
  tr.delete(from, end);
  view.dispatch(tr.insert(tr.mapping.map(to), block));
}

export function dropByHeight(type: string) {
  const line = document.createElement("div");
  line.className = "bg-foreground pointer-events-none fixed z-10 h-0.5";

  function gapOfDrag(view: EditorView, event: DragEvent) {
    const dragged = view.dragging?.slice.content;
    if (dragged?.childCount !== 1 || dragged.firstChild?.type.name !== type) return null;
    event.preventDefault();
    event.stopImmediatePropagation();
    return gapAt(view, event.clientY);
  }

  return new Plugin({
    view: () => ({ destroy: () => line.remove() }),
    props: {
      handleDOMEvents: {
        dragover(view, event) {
          const gap = gapOfDrag(view, event);
          if (!gap) return false;
          const { left, width } = view.dom.getBoundingClientRect();
          Object.assign(line.style, {
            top: `${gap.top}px`,
            left: `${left}px`,
            width: `${width}px`,
          });
          document.body.append(line);
          return true;
        },
        dragleave(view, { relatedTarget }) {
          if (!(relatedTarget instanceof Node && view.dom.contains(relatedTarget))) line.remove();
          return false;
        },
        dragend() {
          line.remove();
          return false;
        },
        drop(view, event) {
          line.remove();
          const gap = gapOfDrag(view, event);
          const [from] = placesOf(type, view.state.doc);
          if (!gap || from === undefined) return false;
          moveBlock(view, from, gap.place);
          return true;
        },
      },
    },
  });
}
