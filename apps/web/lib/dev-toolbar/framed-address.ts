import { type RefObject, useEffect } from "react";

const KEY = "devToolbarAddress";

export function useTellAddress(address: string, isInsideTheDeviceFrame: boolean) {
  useEffect(() => {
    if (isInsideTheDeviceFrame) {
      window.parent.postMessage({ [KEY]: address }, window.location.origin);
    }
  }, [address, isInsideTheDeviceFrame]);
}

export function useFramedAddress(
  frame: RefObject<HTMLIFrameElement | null>,
  onAddress: (address: string) => void,
) {
  useEffect(() => {
    const read = ({ source, origin, data }: MessageEvent<Record<string, unknown> | null>) => {
      if (origin !== window.location.origin || source !== frame.current?.contentWindow) return;
      const address = data?.[KEY];
      if (typeof address === "string") onAddress(address);
    };
    window.addEventListener("message", read);
    return () => window.removeEventListener("message", read);
  }, [frame, onAddress]);
}
