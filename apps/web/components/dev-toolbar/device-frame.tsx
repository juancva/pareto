import { useCallback, useState } from "react";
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
import { FIRST_DEVICE, FIT, type PageSize, scaleToFit, type Zoom } from "@/lib/dev-toolbar/devices";
import { DeviceControls } from "./device-controls";
import { ZoomControls } from "./zoom-controls";

const SPACE_AROUND_THE_PAGE_PX = 48;
const SHORT_SIDE_OF_A_DESKTOP_PX = 864;

interface DeviceFrameProps {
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

export function DeviceFrame({ onClose, onCloseAutoFocus }: DeviceFrameProps) {
  const [address] = useState(() => window.location.href);
  const [device, setDevice] = useState(FIRST_DEVICE);
  const [zoom, setZoom] = useState<Zoom>(FIT);
  const { room, area } = useRoom();
  const { width, height } = device;
  const scale = zoom === FIT ? scaleToFit(device, room) : zoom / 100;

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent
        aria-label="Device view"
        showCloseButton={false}
        onCloseAutoFocus={onCloseAutoFocus}
        className="bg-muted inset-0 flex max-h-none max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none p-0 ring-0 sm:max-w-none"
      >
        <DialogTitle className="sr-only">Device view</DialogTitle>
        <DialogDescription className="sr-only">
          The current page, at the size of a device.
        </DialogDescription>
        <div className="bg-background flex min-h-14 shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-2">
          <DeviceControls device={device} onChange={setDevice} />
          <ZoomControls zoom={zoom} scale={scale} onChange={setZoom} />
          <DialogClose asChild>
            <Button size="sm" variant="outline" className="ml-auto">
              <XIcon />
              Close
            </Button>
          </DialogClose>
        </div>
        <div ref={area} className="flex min-h-0 flex-1 overflow-auto p-6">
          <div className="m-auto shrink-0" style={{ width: width * scale, height: height * scale }}>
            <iframe
              title="Page at this size"
              src={address}
              width={width}
              height={height}
              style={{ transform: `scale(${scale})` }}
              className={cn(
                "bg-background ring-border max-w-none origin-top-left shadow-xl ring-1",
                Math.min(width, height) < SHORT_SIDE_OF_A_DESKTOP_PX ? "rounded-3xl" : "rounded-lg",
              )}
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
