import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default function ProtectedPage() {
  return (
    <div className="flex-1 w-full flex flex-col gap-8 items-center justify-center p-8">
      <div className="text-center flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">
          You are authenticated. This is where your app content goes.
        </p>
      </div>
    </div>
  );
}
