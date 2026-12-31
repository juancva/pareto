import { useEffect, useImperativeHandle, type Ref } from "react";
import { Extension, ReactRenderer, type Editor } from "@tiptap/react";
import type { ResolvedPos } from "@tiptap/pm/model";
import { Plugin, Selection, TextSelection } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { Suggestion, type SuggestionOptions, type SuggestionProps } from "@tiptap/suggestion";

import {
  type ListedOption,
  matchingOptions,
  OptionList,
  useOptionList,
} from "@/components/option-list";

const CHIP = "bg-primary/10 text-primary rounded px-1 py-0.5 font-mono text-[0.85em]";

function placesOf(text: string, code: string): number[] {
  const places: number[] = [];
  for (let at = text.indexOf(code); at >= 0; at = text.indexOf(code, at + code.length)) {
    places.push(at);
  }
  return places;
}

function variableAround($at: ResolvedPos, variables: readonly ListedOption[]) {
  const { parent, parentOffset } = $at;
  const text = parent.textBetween(0, parent.content.size, undefined, "\ufffc");
  for (const { code } of variables) {
    for (const place of placesOf(text, code)) {
      const end = place + code.length;
      if (parentOffset < place || parentOffset > end) continue;
      return { from: $at.start() + place, to: $at.start() + end };
    }
  }
  return null;
}

const selectWholeOnClick = (variables: readonly ListedOption[]) =>
  new Plugin({
    props: {
      handleClick({ state: { doc, tr }, dispatch }, place) {
        const variable = variableAround(doc.resolve(place), variables);
        if (!variable || place === variable.from || place === variable.to) return false;
        dispatch(tr.setSelection(TextSelection.create(doc, variable.from, variable.to)));
        return true;
      },
    },
  });

function deleteWhole(editor: Editor, edge: "from" | "to", variables: readonly ListedOption[]) {
  const { selection } = editor.state;
  const variable = selection.empty && variableAround(selection.$from, variables);
  if (!variable || variable[edge] !== selection.from) return false;
  return editor.commands.deleteRange(variable);
}

const showAsChips = (variables: readonly ListedOption[]) =>
  new Plugin({
    props: {
      attributes: { "aria-autocomplete": "list" },
      decorations({ doc }) {
        const chips: Decoration[] = [];
        doc.descendants(({ text }, position) => {
          if (!text) return;
          for (const { code } of variables) {
            for (const at of placesOf(text, code)) {
              const from = position + at;
              const attributes = { class: CHIP, "data-variable": "" };
              chips.push(Decoration.inline(from, from + code.length, attributes));
            }
          }
        });
        return DecorationSet.create(doc, chips);
      },
    },
  });

export interface VariablePlace {
  insert: (code: string) => void;
  onGone: (forget: () => void) => () => void;
}

const STARTED = /\{+([a-z_ ]*)$/i;
const REST_OF_A_VARIABLE = /^[a-z_ ]*\}/i;

function startedBefore($at: ResolvedPos) {
  const [text, query = ""] = STARTED.exec($at.nodeBefore?.text ?? "") ?? [];
  if (text === undefined || REST_OF_A_VARIABLE.test($at.nodeAfter?.text ?? "")) return null;
  return { range: { from: $at.pos - text.length, to: $at.pos }, query, text };
}

function insertCode(editor: Editor, code: string, at: "caret" | "end") {
  const { doc, selection } = editor.state;
  const hasCaret = at === "caret" && selection.$from.parent.inlineContent;
  if (!hasCaret && !Selection.atEnd(doc).$from.parent.inlineContent) {
    const paragraph = { type: "paragraph", content: [{ type: "text", text: code }] };
    editor.chain().insertContentAt(doc.content.size, paragraph).focus().run();
    return;
  }
  editor
    .chain()
    .focus(hasCaret ? null : "end")
    .command(({ tr }) => {
      const started = tr.selection.empty && startedBefore(tr.selection.$from);
      if (started) tr.insertText(code, started.range.from, started.range.to);
      else tr.insertText(code);
      return true;
    })
    .run();
}

export const placeAt = (at: "caret" | "end", editor: Editor): VariablePlace => ({
  insert: (code) => insertCode(editor, code, at),
  onGone: (forget) => {
    editor.on("destroy", forget);
    return () => void editor.off("destroy", forget);
  },
});

interface MenuHandle {
  handleKey: (key: string) => boolean;
}

type MenuProps = SuggestionProps<ListedOption, ListedOption> & {
  variables: readonly ListedOption[];
  ref?: Ref<MenuHandle>;
};

function useActiveOption(editor: Editor, listId: string, activeId: string | undefined) {
  useEffect(() => {
    const { dom } = editor.view;
    if (!activeId) return;
    dom.setAttribute("aria-controls", listId);
    dom.setAttribute("aria-activedescendant", activeId);
    return () => {
      dom.removeAttribute("aria-controls");
      dom.removeAttribute("aria-activedescendant");
    };
  }, [editor, listId, activeId]);
}

function VariableMenu({ editor, variables, query, command, ref }: MenuProps) {
  const { list, activeId, handleKey } = useOptionList({
    options: matchingOptions(variables, query),
    isFirstActive: true,
    onPick: command,
  });
  useImperativeHandle(ref, () => ({
    handleKey: (key) => handleKey(key === "Tab" ? "Enter" : key),
  }));
  useActiveOption(editor, list.id, activeId);

  if (list.options.length === 0) return null;
  return (
    <div
      data-variable-menu=""
      className="bg-popover text-popover-foreground ring-foreground/10 w-72 max-w-[calc(100vw-1.5rem)] rounded-md shadow-md ring-1"
    >
      <OptionList {...list} label="Variables" />
    </div>
  );
}

const SCREEN_MARGIN = 12;

type Middleware = NonNullable<NonNullable<SuggestionOptions["floatingUi"]>["middleware"]>[number];

const KEEP_ON_SCREEN: Middleware = {
  name: "keepOnScreen",
  fn: ({ x, rects }) => {
    const farthest = document.documentElement.clientWidth - rects.floating.width - SCREEN_MARGIN;
    return { x: Math.max(SCREEN_MARGIN, Math.min(x, farthest)) };
  },
};

function renderMenu(variables: readonly ListedOption[]) {
  let menu: ReactRenderer<MenuHandle, MenuProps> | undefined;
  let unmount: (() => void) | undefined;
  return {
    onStart: (props: SuggestionProps<ListedOption, ListedOption>) => {
      menu = new ReactRenderer(VariableMenu, {
        props: { ...props, variables },
        editor: props.editor,
        className: "z-50",
      });
      unmount = props.mount(menu.element);
    },
    onUpdate: (props: SuggestionProps<ListedOption, ListedOption>) => menu?.updateProps(props),
    onKeyDown: ({ event }: { event: KeyboardEvent }) => menu?.ref?.handleKey(event.key) ?? false,
    onExit: () => {
      unmount?.();
      menu?.destroy();
    },
  };
}

export const createVariables = (variables: readonly ListedOption[]) =>
  Extension.create({
    name: "variables",
    priority: 1000,
    addKeyboardShortcuts: () => ({
      Backspace: ({ editor }) => deleteWhole(editor, "to", variables),
      Delete: ({ editor }) => deleteWhole(editor, "from", variables),
    }),
    addProseMirrorPlugins() {
      return [
        showAsChips(variables),
        selectWholeOnClick(variables),
        Suggestion<ListedOption, ListedOption>({
          editor: this.editor,
          findSuggestionMatch: ({ $position }) => startedBefore($position),
          floatingUi: { middleware: [KEEP_ON_SCREEN] },
          render: () => renderMenu(variables),
          command: ({ editor, range, props }) =>
            editor
              .chain()
              .focus()
              .command(({ tr }) => {
                tr.insertText(props.code, range.from, range.to);
                return true;
              })
              .run(),
        }),
      ];
    },
  });
