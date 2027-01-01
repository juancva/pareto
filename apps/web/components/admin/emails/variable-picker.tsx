"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { Braces } from "lucide-react";

import {
  type ListedOption,
  matchingOptions,
  OptionList,
  useOptionList,
} from "@/components/option-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface VariableButtonProps {
  variables: readonly ListedOption[];
  into: string;
  onPick: (code: string) => void;
}

export function VariableButton({ variables, into, onPick }: VariableButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const hasPicked = useRef(false);
  const { list, activeId, handleKey, restart } = useOptionList({
    options: matchingOptions(variables, search),
    isFirstActive: true,
    onPick: ({ code }) => {
      hasPicked.current = true;
      change(false);
      onPick(code);
    },
  });

  function change(next: boolean) {
    setIsOpen(next);
    setSearch("");
    restart();
  }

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
          <Input
            role="combobox"
            aria-label="Search variables"
            aria-autocomplete="list"
            aria-expanded
            aria-controls={list.id}
            aria-activedescendant={activeId}
            autoComplete="off"
            placeholder="Search variables..."
            value={search}
            onChange={({ target }) => {
              restart();
              setSearch(target.value);
            }}
            onKeyDown={(event: KeyboardEvent) => {
              if (handleKey(event.key)) event.preventDefault();
            }}
          />
          <p className="text-muted-foreground px-1 text-xs">It goes into: {into}.</p>
        </div>
        <OptionList {...list} label="Variables" />
        <p role="status" className="text-muted-foreground px-3 pb-3 empty:hidden">
          {list.options.length === 0 && "No variable like that."}
        </p>
        <p className="text-muted-foreground border-t px-3 py-2 text-xs">
          Need another one? Ask your developer.
        </p>
      </PopoverContent>
    </Popover>
  );
}
