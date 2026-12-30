"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import { Monitor, Smartphone } from "lucide-react";
import { cn } from "@repo/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { Toggle } from "@/components/ui/toggle";
import { useIsMobile } from "@/lib/hooks/use-mobile";

const DEVICES = {
  desktop: { label: "Desktop", icon: Monitor, width: 600 },
  mobile: { label: "Mobile", icon: Smartphone, width: 375 },
} as const;

export type Device = keyof typeof DEVICES;

const DEVICE_NAMES = ["desktop", "mobile"] as const satisfies Device[];

export function useDevice() {
  const isPhone = useIsMobile();
  const [picked, setPicked] = useState<Device | null>(null);
  return [picked ?? (isPhone ? "mobile" : "desktop"), setPicked] as const;
}

interface DeviceSwitchProps {
  device: Device;
  onChange: (device: Device) => void;
}

export function DeviceSwitch({ device, onChange }: DeviceSwitchProps) {
  return (
    <div
      role="group"
      aria-label="Preview size"
      className="bg-background flex gap-1 rounded-lg border p-1"
    >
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

interface EmailFrameProps {
  html: string | null;
  device: Device;
  title: string;
}

const HEIGHT_BEFORE_LOAD = 560;

export function EmailFrame({ html, device, title }: EmailFrameProps) {
  if (html !== null) return <LoadedFrame html={html} device={device} title={title} />;
  return (
    <div
      className="mx-auto w-full"
      style={{ height: HEIGHT_BEFORE_LOAD, maxWidth: DEVICES[device].width }}
    >
      <Skeleton className="size-full" />
    </div>
  );
}

function replaceTheEmail(page: Document, html: string) {
  const next = new DOMParser().parseFromString(html, "text/html");
  page.replaceChild(next.documentElement, page.documentElement);
}

function LoadedFrame({ html, device, title }: EmailFrameProps & { html: string }) {
  const [firstHtml] = useState(html);
  const [page, setPage] = useState<Document | null>(null);
  const [height, setHeight] = useState(HEIGHT_BEFORE_LOAD);
  const htmlInFrame = useRef(firstHtml);

  useEffect(() => {
    if (!page) return;
    if (htmlInFrame.current !== html) replaceTheEmail(page, html);
    htmlInFrame.current = html;
    const size = new ResizeObserver(() => setHeight(page.body.offsetHeight));
    size.observe(page.body);
    return () => size.disconnect();
  }, [page, html]);

  const width = `${DEVICES[device].width}px`;
  const sheet = {
    "--fit": `min(1, tan(atan2(100cqw, ${width})))`,
    width: `min(100cqw, ${width})`,
    minHeight: `calc(${height}px * var(--fit))`,
  } as CSSProperties;

  return (
    <div className="@container flex w-full shrink-0 grow justify-center">
      <div
        style={sheet}
        className={cn("overflow-hidden", device === "mobile" && "ring-border ring-1")}
      >
        <iframe
          title={title}
          sandbox="allow-same-origin"
          tabIndex={-1}
          srcDoc={firstHtml}
          onLoad={({ currentTarget }) => setPage(currentTarget.contentDocument)}
          style={{ width, height: "calc(100% / var(--fit))", scale: "var(--fit)" }}
          className="pointer-events-none block origin-top-left scheme-light"
        />
      </div>
    </div>
  );
}
