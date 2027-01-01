import { useState } from "react";
import type { DeviceView } from "./devices";

const KEY = "dev-toolbar-device-view";

export function useDeviceView() {
  const [view, setView] = useState<DeviceView | null>(() =>
    JSON.parse(sessionStorage.getItem(KEY) ?? "null"),
  );
  const [framedAddress, setFramedAddress] = useState<string | null>(null);

  const changeView = (next: DeviceView | null) => {
    setView(next);
    if (next) {
      sessionStorage.setItem(KEY, JSON.stringify(next));
    } else {
      sessionStorage.removeItem(KEY);
      setFramedAddress(null);
    }
  };
  return { view, changeView, framedAddress, setFramedAddress };
}
