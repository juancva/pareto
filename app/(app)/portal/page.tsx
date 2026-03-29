import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Portal",
};

export default function PortalPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2">
      <h1 className="text-3xl font-bold tracking-tight">Portal</h1>
      <p className="text-muted-foreground">
        Welcome to your portal. This is where your app content goes.
      </p>
    </div>
  );
}
