"use client";

import { useState, useEffect, useRef, useCallback, useId } from "react";
import { Search, X } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn } from "@repo/utils";

interface SearchInputProps {
  onChange: (value: string) => void;
  placeholder?: string;
  "aria-label"?: string;
  defaultValue?: string;
  minLength?: number;
  className?: string;
}

type DebouncedSearchOptions = Required<
  Pick<SearchInputProps, "onChange" | "defaultValue" | "minLength">
>;

function useDebouncedSearch({ onChange, defaultValue, minLength }: DebouncedSearchOptions) {
  const [value, setValue] = useState(defaultValue);
  const inputRef = useRef<HTMLInputElement>(null);
  const onChangeRef = useRef(onChange);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const isFirstRender = useRef(true);
  const lastFiredRef = useRef(defaultValue);

  useEffect(() => {
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    if (document.activeElement !== inputRef.current) {
      setValue(defaultValue);
    }
  }, [defaultValue]);

  const fire = useCallback((search: string) => {
    onChangeRef.current(search);
    lastFiredRef.current = search;
  }, []);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const isTooShort = value.length > 0 && value.length < minLength;
    if (isTooShort && lastFiredRef.current.length < minLength) return;

    timerRef.current = setTimeout(() => fire(isTooShort ? "" : value), 300);
    return () => clearTimeout(timerRef.current);
  }, [value, minLength, fire]);

  const clear = () => {
    clearTimeout(timerRef.current);
    setValue("");
    fire("");
  };

  return { value, setValue, clear, inputRef };
}

export function SearchInput({
  onChange,
  placeholder = "Search...",
  "aria-label": ariaLabel = "Search",
  defaultValue = "",
  minLength = 3,
  className,
}: SearchInputProps) {
  const { value, setValue, clear, inputRef } = useDebouncedSearch({
    onChange,
    defaultValue,
    minLength,
  });
  const hintId = useId();
  const showHint = value.length > 0 && value.length < minLength;

  return (
    <div className={cn("w-full min-w-0 lg:max-w-sm", className)}>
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
          className="pr-8 pl-8"
          aria-label={ariaLabel}
          aria-describedby={showHint ? hintId : undefined}
        />
        {value.length > 0 && (
          <button
            type="button"
            onClick={clear}
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute top-1/2 right-2 -translate-y-1/2 rounded-sm p-1 transition-colors focus-visible:ring-2 focus-visible:outline-none"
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
