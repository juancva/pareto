export function AuthSplitLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      {/* Left panel: branding — hidden on mobile */}
      <div
        aria-hidden="true"
        className="bg-foreground relative hidden flex-col justify-between p-10 lg:flex"
      >
        {/* Top: wordmark */}
        <div className="flex items-center gap-2">
          <div className="bg-primary size-6 rounded-md" />
          <span className="text-background text-sm font-semibold tracking-tight">
            Blueprint
          </span>
        </div>

        {/* Center: decorative dot grid — ds-exception: repeating CSS pattern, no token equivalent */}
        <div
          className="pointer-events-none absolute inset-0 opacity-5"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)",
            backgroundSize: "32px 32px",
          }}
        />

        {/* Bottom: quote + attribution */}
        <blockquote className="space-y-2">
          <p className="text-background/80 text-base leading-relaxed">
            &ldquo;This boilerplate saved us two weeks of setup. Auth, permissions,
            and the admin panel were ready to customize from day one.&rdquo;
          </p>
          <footer>
            <p className="text-background/60 text-sm font-medium">Sofia M.</p>
            <p className="text-background/40 text-xs">Founder, Coralcare</p>
          </footer>
        </blockquote>
      </div>

      {/* Right panel: form area */}
      <div className="flex items-center justify-center p-6 md:p-10">
        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}
