import { Extension } from "@tiptap/react";
import type { Node } from "@tiptap/pm/model";
import { NodeSelection, Plugin, TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { insertPoint } from "@tiptap/pm/transform";

export function placesOf(type: string, doc: Node): number[] {
  const places: number[] = [];
  doc.descendants((node, place) => {
    if (node.type.name === type) places.push(place);
  });
  return places;
}

const keepOne = (type: string, isRequired: boolean) =>
  new Plugin({
    appendTransaction(transactions, before, { doc, tr, schema }) {
      if (!transactions.some(({ docChanged }) => docChanged)) return null;
      const found = placesOf(type, doc);
      const block = schema.nodes[type];
      if (found.length === 1 || !block) return null;
      if (found.length === 0 && !isRequired) return null;

      const [placeBefore] = placesOf(type, before.doc);
      const place =
        placeBefore === undefined
          ? doc.content.size
          : transactions.reduce((at, { mapping }) => mapping.map(at), placeBefore);
      if (found.length === 0) {
        return tr.insert(insertPoint(doc, place, block) ?? doc.content.size, block.create());
      }
      const kept = found.includes(place) ? place : found[0];
      for (const at of found.toReversed()) {
        if (at !== kept) tr.delete(at, at + (doc.nodeAt(at)?.nodeSize ?? 0));
      }
      return tr;
    },
  });

function writeBelow(type: string) {
  function startParagraph({ state, dispatch }: EditorView): boolean {
    const { selection, schema, tr } = state;
    const paragraph = schema.nodes.paragraph;
    if (!(selection instanceof NodeSelection) || selection.node.type.name !== type) return false;
    if (!paragraph) return false;
    tr.insert(selection.to, paragraph.create());
    dispatch(tr.setSelection(TextSelection.create(tr.doc, selection.to + 1)));
    return true;
  }

  function write(view: EditorView, text: string): boolean {
    if (!startParagraph(view)) return false;
    view.dispatch(view.state.tr.insertText(text).scrollIntoView());
    return true;
  }

  return new Plugin({
    props: {
      handleTextInput: (view, _from, _to, text) => write(view, text),
      handleDOMEvents: {
        beforeinput(view, event) {
          if (event.inputType !== "insertText" || !event.data) return false;
          if (!write(view, event.data)) return false;
          event.preventDefault();
          return true;
        },
        compositionstart(view) {
          startParagraph(view);
          return false;
        },
      },
      handlePaste(view) {
        startParagraph(view);
        return false;
      },
    },
  });
}

export const createSingleBlock = (type: string, { isRequired }: { isRequired: boolean }) =>
  Extension.create({
    name: "singleBlock",
    addProseMirrorPlugins: () => [keepOne(type, isRequired), writeBelow(type)],
  });
