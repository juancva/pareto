import Link from "next/link";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <nav className="mb-8">
        <Link href="/" className="text-muted-foreground text-sm underline-offset-4 hover:underline">
          &larr; Back to home
        </Link>
      </nav>
      <article className="[&>p]:text-muted-foreground space-y-4 [&>h1]:text-3xl [&>h1]:font-bold [&>h1]:tracking-tight [&>h2]:mt-8 [&>h2]:text-xl [&>h2]:font-semibold [&>p]:leading-relaxed">
        {children}
      </article>
    </main>
  );
}
