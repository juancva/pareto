import type { ComponentProps, CSSProperties, Ref } from "react";
import { Monitor, Smartphone } from "lucide-react";
import { cn } from "@repo/utils";
import { Toggle } from "@/components/ui/toggle";

const DEVICES = {
  desktop: { label: "Desktop", icon: Monitor, width: 600 },
  mobile: { label: "Mobile", icon: Smartphone, width: 375 },
} as const;

export type Device = keyof typeof DEVICES;

const DEVICE_NAMES = ["desktop", "mobile"] as const satisfies Device[];

export const widthOf = (device: Device) => DEVICES[device].width;

interface DeviceSwitchProps {
  device: Device;
  onChange: (device: Device) => void;
}

export function DeviceSwitch({ device, onChange }: DeviceSwitchProps) {
  return (
    <div role="group" aria-label="Preview size" className="flex gap-1">
      {DEVICE_NAMES.map((name) => {
        const { label, icon: Icon } = DEVICES[name];
        return (
          <Toggle
            key={name}
            size="sm"
            pressed={name === device}
            onPressedChange={() => onChange(name)}
          >
            <Icon aria-hidden />
            {label}
          </Toggle>
        );
      })}
    </div>
  );
}

interface DeviceFrameProps extends Omit<ComponentProps<"iframe">, "height" | "style"> {
  device: Device;
  height?: number;
  title: string;
  ref?: Ref<HTMLIFrameElement>;
}

export function DeviceFrame({ device, height, className, ...frame }: DeviceFrameProps) {
  const width = `${widthOf(device)}px`;
  const fullHeight = height === undefined ? "100cqh" : `calc(${height}px * var(--fit))`;
  const sheet = {
    "--fit": `min(1, tan(atan2(100cqw, ${width})))`,
    width: `min(100cqw, ${width})`,
    height: fullHeight,
  } as CSSProperties;

  return (
    <div
      className={cn(
        "w-full",
        height === undefined ? "@container-size min-h-0 flex-1" : "@container",
      )}
    >
      <div style={sheet} className="mx-auto overflow-hidden rounded-lg shadow-sm">
        <iframe
          sandbox="allow-same-origin"
          style={{ width, height: `calc(${fullHeight} / var(--fit))`, scale: "var(--fit)" }}
          className={cn("block origin-top-left scheme-light", className)}
          {...frame}
        />
      </div>
    </div>
  );
}
