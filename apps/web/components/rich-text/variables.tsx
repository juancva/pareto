import { useEffect, useImperativeHandle, type Ref } from "react";
import { Extension, ReactRenderer, type Editor } from "@tiptap/react";
import { Plugin, Selection } from "@tiptap/pm/state";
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
      tr.insertText(code);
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

const STARTED = /\{+([a-z_ ]*)$/i;
const REST_OF_A_VARIABLE = /^[a-z_ ]*\}/i;

const findStarted: SuggestionOptions["findSuggestionMatch"] = ({ $position }) => {
  const [text, query = ""] = STARTED.exec($position.nodeBefore?.text ?? "") ?? [];
  if (text === undefined || REST_OF_A_VARIABLE.test($position.nodeAfter?.text ?? "")) return null;
  return { range: { from: $position.pos - text.length, to: $position.pos }, query, text };
};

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
    addProseMirrorPlugins() {
      return [
        showAsChips(variables),
        Suggestion<ListedOption, ListedOption>({
          editor: this.editor,
          findSuggestionMatch: findStarted,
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
