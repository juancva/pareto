"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { Braces, Search } from "lucide-react";

import {
  type ListedOption,
  matchingOptions,
  OptionList,
  useOptionList,
} from "@/components/option-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface VariablePickerProps {
  variables: readonly ListedOption[];
  into: string;
  onPick: (code: string) => void;
}

function useVariablePicker({ variables, onPick }: VariablePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const { list, activeId, handleKey, restart } = useOptionList({
    options: matchingOptions(variables, search),
    isFirstActive: true,
    onPick: ({ code }) => {
      change(false);
      onPick(code);
    },
  });

  function change(next: boolean) {
    setIsOpen(next);
    setSearch("");
    restart();
  }

  const input = {
    role: "combobox",
    "aria-label": "Search variables",
    "aria-autocomplete": "list",
    "aria-expanded": isOpen,
    "aria-controls": isOpen ? list.id : undefined,
    "aria-activedescendant": isOpen ? activeId : undefined,
    autoComplete: "off",
    placeholder: "Search variables...",
    value: search,
    onChange: ({ target }: { target: HTMLInputElement }) => {
      restart();
      setSearch(target.value);
      setIsOpen(true);
    },
    onKeyDown: (event: KeyboardEvent) => {
      if (!isOpen && event.key === "ArrowDown") change(true);
      else if (!isOpen || !handleKey(event.key)) return;
      event.preventDefault();
    },
  } as const;

  return { isOpen, change, input, list };
}

function VariableOptions({ list }: Pick<ReturnType<typeof useVariablePicker>, "list">) {
  return (
    <>
      <OptionList {...list} label="Variables" />
      <p role="status" className="text-muted-foreground px-3 pb-3 empty:hidden">
        {list.options.length === 0 && "No variable like that."}
      </p>
      <p className="text-muted-foreground border-t px-3 py-2 text-xs">
        Need another one? Ask your developer.
      </p>
    </>
  );
}

export function VariableSearch(props: VariablePickerProps) {
  const { isOpen, change, input, list } = useVariablePicker(props);
  const field = useRef<HTMLDivElement>(null);

  return (
    <section aria-label="Variables" className="flex flex-col gap-2">
      <h2 className="text-sm font-medium tracking-normal">Variables</h2>
      <Popover open={isOpen} onOpenChange={change}>
        <PopoverAnchor asChild>
          <div ref={field} className="relative">
            <Search
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
              aria-hidden
            />
            <Input {...input} className="pl-8" onClick={() => change(true)} />
          </div>
        </PopoverAnchor>
        <PopoverContent
          align="start"
          aria-label="Variables"
          className="w-80 gap-0 p-0"
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onInteractOutside={(event) => {
            const { target } = event;
            if (target instanceof Node && field.current?.contains(target)) event.preventDefault();
          }}
        >
          <VariableOptions list={list} />
        </PopoverContent>
      </Popover>
      <p className="text-muted-foreground text-xs">It goes into: {props.into}.</p>
    </section>
  );
}

export function VariableButton({ onPick, ...props }: VariablePickerProps) {
  const hasPicked = useRef(false);
  const { isOpen, change, input, list } = useVariablePicker({
    ...props,
    onPick: (code) => {
      hasPicked.current = true;
      onPick(code);
    },
  });

  return (
    <Popover open={isOpen} onOpenChange={change}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm">
          <Braces data-icon="inline-start" />
          Variables
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label="Variables"
        className="w-80 max-w-[calc(100vw-2rem)] gap-0 p-0"
        onCloseAutoFocus={(event) => {
          if (hasPicked.current) event.preventDefault();
          hasPicked.current = false;
        }}
      >
        <div className="flex flex-col gap-2 p-2 pb-0">
          <Input {...input} />
          <p className="text-muted-foreground px-1 text-xs">It goes into: {props.into}.</p>
        </div>
        <VariableOptions list={list} />
      </PopoverContent>
    </Popover>
  );
}
