export interface PageSize {
  width: number;
  height: number;
}

export interface Device extends PageSize {
  name: string;
}

export type DeviceKind = "Phone" | "Tablet" | "Desktop";

export const FIRST_DEVICE: Device = { name: "iPhone", width: 402, height: 874 };

export const DEVICES_BY_KIND: readonly {
  kind: DeviceKind;
  devices: readonly [Device, ...Device[]];
}[] = [
  { kind: "Phone", devices: [FIRST_DEVICE, { name: "Android", width: 360, height: 800 }] },
  {
    kind: "Tablet",
    devices: [
      { name: "iPad", width: 820, height: 1180 },
      { name: "Android tablet", width: 800, height: 1280 },
    ],
  },
  {
    kind: "Desktop",
    devices: [
      { name: "Laptop", width: 1536, height: 864 },
      { name: "Monitor", width: 1920, height: 1080 },
    ],
  },
];

export const CUSTOM_SIZE = "Custom";
export const SIZE_LIMITS = { min: 240, max: 3840 };
export const ZOOM_LIMITS = { min: 10, max: 200 };
export const ZOOM_PRESETS = [50, 75, 100, 125];

export const FIT = "fit";
export type Zoom = number | typeof FIT;

export function scaleToFit(page: PageSize, room: PageSize): number {
  const scale = Math.min(1, room.width / page.width, room.height / page.height);
  return Math.max(ZOOM_LIMITS.min / 100, scale);
}
