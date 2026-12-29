import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@repo/utils";

interface OptionFilterProps<Value extends string> {
  label: string;
  allLabel: string;
  value: Value | null;
  options: ReadonlyArray<{ value: Value; label: string }>;
  onChange: (value: Value | null) => void;
  className: string;
}

export function OptionFilter<Value extends string>({
  label,
  allLabel,
  value,
  options,
  onChange,
  className,
}: OptionFilterProps<Value>) {
  return (
    <Select
      value={value ?? "all"}
      onValueChange={(chosen) =>
        onChange(options.find((option) => option.value === chosen)?.value ?? null)
      }
    >
      <SelectTrigger className={cn("w-full min-w-0", className)} aria-label={label}>
        <SelectValue placeholder={allLabel} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{allLabel}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
