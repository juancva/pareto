import Link from "next/link";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <nav className="mb-8">
        <Link href="/" className="text-muted-foreground text-sm underline-offset-4 hover:underline">
          &larr; Back to home
        </Link>
      </nav>
      <article className="prose prose-neutral dark:prose-invert">{children}</article>
    </div>
  );
}
