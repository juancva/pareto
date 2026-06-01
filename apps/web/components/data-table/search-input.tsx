"use client";

import { useState, useEffect, useRef, useCallback, useId } from "react";
import { Search, X } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn } from "@pareto/utils";

interface SearchInputProps {
  /** Debounced callback fired after 300ms of inactivity. */
  onChange: (value: string) => void;
  /** Descriptive placeholder (e.g., "Search by name, email, or ID..."). */
  placeholder?: string;
  /** Accessible label for the search input. */
  "aria-label"?: string;
  /** Initial value (for controlled URL state sync). */
  defaultValue?: string;
  /** Minimum characters before triggering search (pg_trgm needs 3). */
  minLength?: number;
  className?: string;
}

export function SearchInput({
  onChange,
  placeholder = "Search...",
  "aria-label": ariaLabel = "Search",
  defaultValue = "",
  minLength = 3,
  className,
}: SearchInputProps) {
  const [value, setValue] = useState(defaultValue);
  const hintId = useId();
  const onChangeRef = useRef(onChange);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const isFirstRender = useRef(true);
  const lastFiredRef = useRef(defaultValue);
  const inputRef = useRef<HTMLInputElement>(null);

  // Keep onChange ref current without triggering effects
  useEffect(() => {
    onChangeRef.current = onChange;
  });

  // Sync internal state when defaultValue changes (browser back-nav, external URL update).
  // Skip if the input is currently focused — user is actively typing and external state
  // changes (e.g. droppedBelowThreshold clearing the URL) must not overwrite their text.
  useEffect(() => {
    if (document.activeElement !== inputRef.current) {
      setValue(defaultValue);
    }
  }, [defaultValue]);

  // Debounce with minLength gate: fires when value meets threshold or is empty.
  // When dropping below minLength from a previously-fired search, clears stale results.
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const shouldFire = value.length === 0 || value.length >= minLength;
    const droppedBelowThreshold =
      value.length > 0 && value.length < minLength && lastFiredRef.current.length >= minLength;

    if (droppedBelowThreshold) {
      // Clear stale results when user deletes below threshold
      timerRef.current = setTimeout(() => {
        onChangeRef.current("");
        lastFiredRef.current = "";
      }, 300);
      return () => clearTimeout(timerRef.current);
    }

    if (!shouldFire) return;

    timerRef.current = setTimeout(() => {
      onChangeRef.current(value);
      lastFiredRef.current = value;
    }, 300);
    return () => clearTimeout(timerRef.current);
  }, [value, minLength]);

  const handleClear = useCallback(() => {
    clearTimeout(timerRef.current);
    setValue("");
    onChangeRef.current("");
    lastFiredRef.current = "";
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Escape") {
        handleClear();
      }
    },
    [handleClear],
  );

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
          onKeyDown={handleKeyDown}
          className="pr-8 pl-8"
          aria-label={ariaLabel}
          aria-describedby={showHint ? hintId : undefined}
        />
        {value.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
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
