"use client";

import { useState, useEffect, useRef, useCallback, useId } from "react";
import { Search, X } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn } from "@repo/utils";

interface SearchInputProps {
  initialSearch?: string;
  onChange: (value: string) => void;
  placeholder: string;
  "aria-label": string;
  className?: string;
}

const MIN_LENGTH = 3;

function useDebouncedSearch(initialSearch: string, onChange: SearchInputProps["onChange"]) {
  const [value, setValue] = useState(initialSearch);
  const onChangeRef = useRef(onChange);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastFiredRef = useRef(initialSearch);

  useEffect(() => {
    onChangeRef.current = onChange;
  });

  const fire = useCallback((search: string) => {
    onChangeRef.current(search);
    lastFiredRef.current = search;
  }, []);

  useEffect(() => {
    const isTooShort = value.length > 0 && value.length < MIN_LENGTH;
    if (isTooShort && lastFiredRef.current.length < MIN_LENGTH) return;

    const search = isTooShort ? "" : value;
    if (search === lastFiredRef.current) return;

    timerRef.current = setTimeout(() => fire(search), 300);
    return () => clearTimeout(timerRef.current);
  }, [value, fire]);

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
  placeholder,
  "aria-label": ariaLabel,
  className,
}: SearchInputProps) {
  const { value, setValue, clear } = useDebouncedSearch(initialSearch, onChange);
  const inputRef = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const showHint = value.length > 0 && value.length < MIN_LENGTH;

  return (
    <div className={cn("w-full min-w-0", className)}>
      <div className="relative">
        <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
        <Input
          ref={inputRef}
          placeholder={placeholder}
          value={value}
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
          Type at least {MIN_LENGTH} characters
        </p>
      )}
    </div>
  );
}
