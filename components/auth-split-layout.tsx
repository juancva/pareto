export function AuthSplitLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <div
        aria-hidden="true"
        className="bg-muted relative hidden flex-col justify-end p-10 lg:flex"
      >
        <p className="text-muted-foreground text-sm font-medium">Blueprint</p>
      </div>
      <div className="flex items-center justify-center p-6 md:p-10">
        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}
