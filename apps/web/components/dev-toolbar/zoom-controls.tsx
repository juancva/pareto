import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FIT, type Zoom, ZOOM_LIMITS, ZOOM_PRESETS } from "@/lib/dev-toolbar/devices";
import { NumberInput } from "./number-input";

interface ZoomControlsProps {
  zoom: Zoom;
  scale: number;
  onChange: (zoom: Zoom) => void;
}

export function ZoomControls({ zoom, scale, onChange }: ZoomControlsProps) {
  return (
    <div className="flex items-center gap-1.5">
      <NumberInput
        label="Zoom"
        suffix="%"
        value={Math.round(scale * 100)}
        limits={ZOOM_LIMITS}
        onChange={onChange}
      />
      <Select
        value={String(zoom)}
        onValueChange={(value) => onChange(value === FIT ? FIT : Number(value))}
      >
        <SelectTrigger size="sm" aria-label="Zoom presets" className="w-20">
          <SelectValue>{zoom === FIT ? "Fit" : "Zoom"}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectItem value={FIT}>Fit</SelectItem>
            {ZOOM_PRESETS.map((preset) => (
              <SelectItem key={preset} value={String(preset)}>
                {`${preset}%`}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  );
}
