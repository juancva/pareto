"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { Search, X } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface SearchInputProps {
  /** Debounced callback fired after 300ms of inactivity. */
  onChange: (value: string) => void;
  /** Descriptive placeholder (e.g., "Search by name or email..."). */
  placeholder?: string;
  /** Accessible label for the search input. */
  "aria-label"?: string;
  /** Initial value (for controlled URL state sync). */
  defaultValue?: string;
  className?: string;
}

export function SearchInput({
  onChange,
  placeholder = "Search...",
  "aria-label": ariaLabel = "Search",
  defaultValue = "",
  className,
}: SearchInputProps) {
  const [value, setValue] = useState(defaultValue);
  const onChangeRef = useRef(onChange);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const isFirstRender = useRef(true);

  // Keep onChange ref current without triggering effects
  useEffect(() => {
    onChangeRef.current = onChange;
  });

  // Sync internal state when defaultValue changes (browser back-nav, external URL update)
  useEffect(() => {
    setValue(defaultValue);
  }, [defaultValue]);

  // Debounce: only fires on user-initiated changes (skip first render)
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    timerRef.current = setTimeout(() => onChangeRef.current(value), 300);
    return () => clearTimeout(timerRef.current);
  }, [value]);

  const handleClear = useCallback(() => {
    clearTimeout(timerRef.current);
    setValue("");
    onChangeRef.current("");
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Escape") {
        handleClear();
      }
    },
    [handleClear],
  );

  return (
    <div className={cn("relative w-full min-w-0 sm:max-w-sm", className)}>
      <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
      <Input
        placeholder={placeholder}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={handleKeyDown}
        className="pr-8 pl-8"
        aria-label={ariaLabel}
      />
      {value.length > 0 && (
        <button
          type="button"
          onClick={handleClear}
          className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2 rounded-sm p-0.5 transition-colors"
          aria-label="Clear search"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}
