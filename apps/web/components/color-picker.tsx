"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { HexColorPicker } from "react-colorful";

import { cn } from "@blueprint/utils";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface ColorPickerProps {
  /** Current hex color value (e.g., "#3B82F6"). */
  value: string;
  /** Called with the new hex color when user picks or types one. */
  onChange: (hex: string) => void;
  /** Additional classes for the trigger button. */
  className?: string;
}

const HEX_REGEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Color picker: swatch button that opens a Popover with HexColorPicker + hex input.
 * Uses react-colorful (3KB, zero deps).
 */
export function ColorPicker({ value, onChange, className }: ColorPickerProps) {
  const [inputValue, setInputValue] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  // Sync inputValue when parent value changes (e.g., reset to default).
  // Focus-guarded to avoid clobbering active typing. See standard: frontend/useEffect-discipline.
  useEffect(() => {
    if (document.activeElement !== inputRef.current) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setInputValue(value);
    }
  }, [value]);

  const handlePickerChange = useCallback(
    (hex: string) => {
      setInputValue(hex);
      onChange(hex);
    },
    [onChange],
  );

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      setInputValue(raw);
      if (HEX_REGEX.test(raw)) {
        onChange(raw);
      }
    },
    [onChange],
  );

  const handleInputBlur = useCallback(() => {
    if (!HEX_REGEX.test(inputValue)) {
      setInputValue(value);
    }
  }, [inputValue, value]);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "border-input ring-offset-background focus-visible:ring-ring inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
            className,
          )}
          aria-label={`Pick color, current: ${value}`}
        >
          <span
            className="size-4 shrink-0 rounded-sm border"
            style={{ backgroundColor: value }} /* ds-exception: dynamic color swatch */
            aria-hidden="true"
          />
          <span className="text-foreground font-mono text-xs">{value}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-3" align="start">
        <div className="flex flex-col gap-3">
          <HexColorPicker color={value} onChange={handlePickerChange} />
          <Input
            ref={inputRef}
            value={inputValue}
            onChange={handleInputChange}
            onBlur={handleInputBlur}
            placeholder="#000000"
            className="font-mono text-xs"
            maxLength={7}
            aria-label="Hex color value"
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}
