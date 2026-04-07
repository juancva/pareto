import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default function DashboardPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-6 lg:px-6 lg:py-8">
      <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
      <p className="text-muted-foreground">
        Welcome to your portal. This is where your app content goes.
      </p>
    </div>
  );
}
