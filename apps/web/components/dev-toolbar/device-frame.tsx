import { type ReactNode, type RefObject, useCallback, useState } from "react";
import { XIcon } from "lucide-react";
import { cn } from "@repo/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { type DeviceView, FIT, type PageSize, scaleToFit } from "@/lib/dev-toolbar/devices";
import { useFramedAddress } from "@/lib/dev-toolbar/framed-address";
import { DeviceControls } from "./device-controls";
import { ZoomControls } from "./zoom-controls";

const SPACE_AROUND_THE_PAGE_PX = 48;
const SHORT_SIDE_OF_A_DESKTOP_PX = 864;

interface DeviceFrameProps {
  frame: RefObject<HTMLIFrameElement | null>;
  view: DeviceView;
  toolbar: ReactNode;
  onChange: (view: DeviceView) => void;
  onAddress: (address: string) => void;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
}

function useRoom() {
  const [room, setRoom] = useState<PageSize>({ width: 0, height: 0 });
  const area = useCallback((node: HTMLDivElement) => {
    const observer = new ResizeObserver(() =>
      setRoom({
        width: node.offsetWidth - SPACE_AROUND_THE_PAGE_PX,
        height: node.offsetHeight - SPACE_AROUND_THE_PAGE_PX,
      }),
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return { room, area };
}

function CloseButton() {
  return (
    <DialogClose asChild>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label="Close device view"
        title="Close device view"
        className="absolute top-3 right-3"
      >
        <XIcon />
      </Button>
    </DialogClose>
  );
}

export function DeviceFrame({
  frame,
  view,
  toolbar,
  onChange,
  onAddress,
  onClose,
  onCloseAutoFocus,
}: DeviceFrameProps) {
  const [address] = useState(() => window.location.href);
  useFramedAddress(frame, onAddress);
  const { device, zoom } = view;
  const { room, area } = useRoom();
  const { width, height } = device;
  const isDesktop = Math.min(width, height) >= SHORT_SIDE_OF_A_DESKTOP_PX;
  const scale = zoom === FIT ? scaleToFit(device, room) : zoom / 100;

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent
        aria-label="Device view"
        showCloseButton={false}
        onCloseAutoFocus={onCloseAutoFocus}
        className={cn(
          "bg-muted inset-0 flex max-h-none max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none p-0 ring-0 sm:max-w-none",
          !isDesktop && "lg:flex-row",
        )}
      >
        <DialogTitle className="sr-only">Device view</DialogTitle>
        <DialogDescription className="sr-only">
          The current page, at the size of a device.
        </DialogDescription>
        <div
          className={cn(
            "bg-background relative mx-4 mt-4 flex shrink-0 flex-wrap items-center gap-3 rounded-xl border p-3 shadow-lg",
            !isDesktop && "lg:mr-0 lg:w-56 lg:flex-col lg:items-stretch lg:self-start",
          )}
        >
          <DeviceControls
            device={device}
            onChange={(next) => onChange({ ...view, device: next })}
          />
          <ZoomControls
            zoom={zoom}
            scale={scale}
            onChange={(next) => onChange({ ...view, zoom: next })}
          />
          <CloseButton />
        </div>
        <div
          ref={area}
          className={cn("flex min-h-0 flex-1 overflow-auto p-6", !isDesktop && "lg:mr-60")}
        >
          <div className="m-auto shrink-0" style={{ width: width * scale, height: height * scale }}>
            <iframe
              ref={frame}
              title="Page at this size"
              src={address}
              width={width}
              height={height}
              style={{ transform: `scale(${scale})` }}
              className={cn(
                "bg-background ring-border max-w-none origin-top-left shadow-xl ring-1",
                isDesktop ? "rounded-lg" : "rounded-3xl",
              )}
            />
          </div>
        </div>
        {toolbar}
      </DialogContent>
    </Dialog>
  );
}
