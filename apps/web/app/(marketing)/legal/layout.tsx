import { LegalNav } from "@/app/legal/legal-nav";
import { LegalRealtimeWatcher } from "@/app/legal/legal-realtime-watcher";

export default function LegalMarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl flex-1 px-6 pt-8 pb-16">
      <LegalRealtimeWatcher />
      <LegalNav />
      <article className="[&>p]:text-foreground space-y-4 [&_.prose_p]:text-justify [&>h1]:text-3xl [&>h1]:font-bold [&>h1]:tracking-tight [&>h2]:mt-8 [&>h2]:text-xl [&>h2]:font-semibold [&>p]:leading-relaxed">
        {children}
      </article>
    </div>
  );
}
