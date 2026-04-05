"use client"

import { useTheme } from "next-themes"
// SSoT: all consumers must import { toast } from "@/components/ui/sonner"
// (this re-export includes dedup guards). Never import toast from "sonner" directly.
import { toast, Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

/* ------------------------------------------------------------------ */
/*  Toast dedup: suppress identical toasts fired within 300ms          */
/* ------------------------------------------------------------------ */

const DEDUP_WINDOW_MS = 300;
let lastToastKey = "";
let lastToastTime = 0;

const originalSuccess = toast.success;
const originalError = toast.error;
const originalWarning = toast.warning;
const originalInfo = toast.info;

function shouldDedup(message: unknown): boolean {
  const msg = typeof message === "string" ? message : "";
  if (!msg) return false;
  const now = Date.now();
  if (msg === lastToastKey && now - lastToastTime < DEDUP_WINDOW_MS) return true;
  lastToastKey = msg;
  lastToastTime = now;
  return false;
}

toast.success = ((message: Parameters<typeof toast.success>[0], data?: Parameters<typeof toast.success>[1]) => {
  if (shouldDedup(message)) return;
  return originalSuccess(message, data);
}) as typeof toast.success;

toast.error = ((message: Parameters<typeof toast.error>[0], data?: Parameters<typeof toast.error>[1]) => {
  if (shouldDedup(message)) return;
  return originalError(message, data);
}) as typeof toast.error;

toast.warning = ((message: Parameters<typeof toast.warning>[0], data?: Parameters<typeof toast.warning>[1]) => {
  if (shouldDedup(message)) return;
  return originalWarning(message, data);
}) as typeof toast.warning;

toast.info = ((message: Parameters<typeof toast.info>[0], data?: Parameters<typeof toast.info>[1]) => {
  if (shouldDedup(message)) return;
  return originalInfo(message, data);
}) as typeof toast.info;

/* ------------------------------------------------------------------ */

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        success: (
          <CircleCheckIcon className="size-4" />
        ),
        info: (
          <InfoIcon className="size-4" />
        ),
        warning: (
          <TriangleAlertIcon className="size-4" />
        ),
        error: (
          <OctagonXIcon className="size-4" />
        ),
        loading: (
          <Loader2Icon className="size-4 animate-spin" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast",
        },
      }}
      {...props}
    />
  )
}

export { Toaster, toast }
