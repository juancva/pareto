"use client";

import { useState, useEffect, useRef, useCallback, useId } from "react";
import { Search, X } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn } from "@repo/utils";

interface SearchInputProps {
  initialSearch?: string;
  onChange: (value: string) => void;
  onPendingChange?: (isPending: boolean) => void;
  minLength?: number;
  placeholder: string;
  "aria-label": string;
  className?: string;
}

type SearchListeners = Pick<SearchInputProps, "onChange" | "onPendingChange">;

function useDebouncedSearch(initialSearch: string, minLength: number, listeners: SearchListeners) {
  const [value, setValue] = useState(initialSearch);
  const listenersRef = useRef(listeners);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastFiredRef = useRef(initialSearch);

  useEffect(() => {
    listenersRef.current = listeners;
  });

  const fire = useCallback((search: string) => {
    listenersRef.current.onChange(search);
    listenersRef.current.onPendingChange?.(false);
    lastFiredRef.current = search;
  }, []);

  useEffect(() => {
    const isTooShort = value.length > 0 && value.length < minLength;
    if (isTooShort && lastFiredRef.current.length < minLength) return;

    const search = isTooShort ? "" : value;
    if (search === lastFiredRef.current) return;

    listenersRef.current.onPendingChange?.(true);
    timerRef.current = setTimeout(() => fire(search), 300);
    return () => {
      clearTimeout(timerRef.current);
      listenersRef.current.onPendingChange?.(false);
    };
  }, [value, minLength, fire]);

  const clear = () => {
    clearTimeout(timerRef.current);
    setValue("");
    fire("");
  };

  return { value, setValue, clear };
}

export function SearchInput({
  initialSearch = "",
  onChange,
  onPendingChange,
  minLength = 3,
  placeholder,
  "aria-label": ariaLabel,
  className,
}: SearchInputProps) {
  const { value, setValue, clear } = useDebouncedSearch(initialSearch, minLength, {
    onChange,
    onPendingChange,
  });
  const inputRef = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const showHint = value.length > 0 && value.length < minLength;

  return (
    <div className={cn("w-full min-w-0", className)}>
      <div className="relative">
        <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
        <Input
          ref={inputRef}
          placeholder={placeholder}
          value={value}
          maxLength={200}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") clear();
          }}
          className="pr-11 pl-8"
          aria-label={ariaLabel}
          aria-describedby={showHint ? hintId : undefined}
        />
        {value.length > 0 && (
          <button
            type="button"
            onClick={() => {
              clear();
              inputRef.current?.focus();
            }}
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute top-1/2 right-0 flex size-9 -translate-y-1/2 items-center justify-center rounded-sm transition-colors focus-visible:ring-2 focus-visible:outline-none pointer-coarse:size-11"
            aria-label="Clear search"
          >
            <X className="size-4" />
          </button>
        )}
      </div>
      {showHint && (
        <p id={hintId} className="text-muted-foreground mt-1 text-xs">
          Type at least {minLength} characters
        </p>
      )}
    </div>
  );
}
