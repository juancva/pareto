import {
  type LucideIcon,
  MonitorIcon,
  RotateCwSquareIcon,
  SmartphoneIcon,
  TabletIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CUSTOM_SIZE,
  type Device,
  type DeviceKind,
  DEVICES_BY_KIND,
  SIZE_LIMITS,
} from "@/lib/dev-toolbar/devices";
import { NumberInput } from "./number-input";

const ICONS: Record<DeviceKind, LucideIcon> = {
  Phone: SmartphoneIcon,
  Tablet: TabletIcon,
  Desktop: MonitorIcon,
};
const DEVICES = DEVICES_BY_KIND.flatMap(({ devices }) => devices);

interface DeviceControlsProps {
  device: Device;
  onChange: (device: Device) => void;
}

function KindButtons({ device, onChange }: DeviceControlsProps) {
  return (
    <div className="flex gap-1">
      {DEVICES_BY_KIND.map(({ kind, devices }) => {
        const Icon = ICONS[kind];
        const isCurrent = devices.some(({ name }) => name === device.name);
        return (
          <Button
            key={kind}
            size="icon-sm"
            variant={isCurrent ? "secondary" : "ghost"}
            aria-label={kind}
            title={kind}
            aria-pressed={isCurrent}
            onClick={() => onChange(devices[0])}
          >
            <Icon />
          </Button>
        );
      })}
    </div>
  );
}

function DeviceSelect({ device, onChange }: DeviceControlsProps) {
  const choose = (name: string) => {
    const chosen = DEVICES.find((option) => option.name === name);
    if (chosen) onChange(chosen);
  };

  return (
    <Select value={device.name} onValueChange={choose}>
      <SelectTrigger size="sm" aria-label="Device" className="w-auto min-w-44">
        <SelectValue>{device.name}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {DEVICES_BY_KIND.map(({ kind, devices }) => (
          <SelectGroup key={kind}>
            <SelectLabel>{kind}</SelectLabel>
            {devices.map(({ name, width, height }) => (
              <SelectItem key={name} value={name}>
                {name}
                <span className="text-muted-foreground">{`${width} × ${height}`}</span>
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}

export function DeviceControls({ device, onChange }: DeviceControlsProps) {
  const { name, width, height } = device;
  return (
    <>
      <KindButtons device={device} onChange={onChange} />
      <DeviceSelect device={device} onChange={onChange} />
      <div className="flex items-center gap-1.5">
        <NumberInput
          label="Width"
          value={width}
          limits={SIZE_LIMITS}
          onChange={(typed) => onChange({ name: CUSTOM_SIZE, width: typed, height })}
        />
        <span className="text-muted-foreground text-sm">×</span>
        <NumberInput
          label="Height"
          value={height}
          limits={SIZE_LIMITS}
          onChange={(typed) => onChange({ name: CUSTOM_SIZE, width, height: typed })}
        />
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Rotate"
          title="Rotate"
          onClick={() => onChange({ name, width: height, height: width })}
        >
          <RotateCwSquareIcon />
        </Button>
      </div>
    </>
  );
}
