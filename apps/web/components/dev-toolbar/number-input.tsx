import { useState } from "react";
import { cn } from "@repo/utils";
import { Input } from "@/components/ui/input";

interface NumberInputProps {
  label: string;
  value: number;
  limits: { min: number; max: number };
  suffix?: string;
  onChange: (value: number) => void;
}

export function NumberInput({ label, value, limits, suffix, onChange }: NumberInputProps) {
  const [typed, setTyped] = useState<string | null>(null);

  const save = () => {
    const next = Number.parseInt(typed ?? "", 10);
    if (Number.isFinite(next)) onChange(Math.min(limits.max, Math.max(limits.min, next)));
    setTyped(null);
  };

  return (
    <span className="relative">
      <Input
        aria-label={label}
        inputMode="numeric"
        className={cn("h-8 w-16 text-center tabular-nums", suffix && "pr-6")}
        value={typed ?? String(value)}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setTyped(event.target.value)}
        onBlur={save}
        onKeyDown={(event) => event.key === "Enter" && save()}
      />
      {suffix && (
        <span className="text-muted-foreground pointer-events-none absolute inset-y-0 right-2 flex items-center text-xs">
          {suffix}
        </span>
      )}
    </span>
  );
}
