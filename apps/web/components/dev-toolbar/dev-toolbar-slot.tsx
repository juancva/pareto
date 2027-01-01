"use client";

import dynamic from "next/dynamic";

const DevToolbar = process.env.DEV_TOOLBAR_PLACE
  ? dynamic(() => import("./dev-toolbar").then((mod) => mod.DevToolbar), { ssr: false })
  : null;

export function DevToolbarSlot() {
  return DevToolbar && <DevToolbar />;
}
