"use client";

import { useId, useState } from "react";
import { cn } from "@repo/utils";

export interface ListedOption {
  code: string;
  label: string;
}

export function matchingOptions<T extends ListedOption>(options: readonly T[], search: string) {
  const wanted = search.trim().toLowerCase();
  return options.filter(({ code, label }) => `${label} ${code}`.toLowerCase().includes(wanted));
}

interface OptionListOptions {
  options: readonly ListedOption[];
  isFirstActive: boolean;
  onPick: (option: ListedOption) => void;
}

export function useOptionList({ options, isFirstActive, onPick }: OptionListOptions) {
  const id = useId();
  const start = isFirstActive ? 0 : -1;
  const [chosen, setChosen] = useState(start);
  const activeIndex = Math.min(chosen, options.length - 1);
  const active = options[activeIndex];

  function handleKey(key: string): boolean {
    if (options.length === 0) return false;
    if (key === "ArrowDown") setChosen((activeIndex + 1) % options.length);
    else if (key === "ArrowUp") {
      setChosen((Math.max(activeIndex, 0) + options.length - 1) % options.length);
    } else if (key === "Enter" && active) onPick(active);
    else return false;
    return true;
  }

  return {
    handleKey,
    restart: () => setChosen(start),
    activeId: active && `${id}-${activeIndex}`,
    list: { id, options, activeIndex, onPoint: setChosen, onPick },
  };
}

const keepInView = (option: HTMLElement | null) => option?.scrollIntoView({ block: "nearest" });

type OptionListProps = ReturnType<typeof useOptionList>["list"] & { label: string };

export function OptionList({ id, label, options, activeIndex, onPoint, onPick }: OptionListProps) {
  return (
    <div id={id} role="listbox" aria-label={label} className="flex flex-col p-1">
      {options.map((option, index) => (
        <button
          key={option.code}
          id={`${id}-${index}`}
          ref={index === activeIndex ? keepInView : undefined}
          type="button"
          role="option"
          tabIndex={-1}
          aria-selected={index === activeIndex}
          onMouseDown={(event) => event.preventDefault()}
          onMouseMove={() => onPoint(index)}
          onClick={() => onPick(option)}
          className={cn(
            "flex min-h-9 items-center justify-between gap-4 rounded-sm px-2 py-1 text-left text-sm pointer-coarse:min-h-11",
            index === activeIndex && "bg-accent text-accent-foreground",
          )}
        >
          <span className="font-medium">{option.label}</span>
          <span className="text-muted-foreground font-mono text-xs">{option.code}</span>
        </button>
      ))}
    </div>
  );
}
