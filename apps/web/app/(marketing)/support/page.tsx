import type { Metadata } from "next";

import { ExternalLink, MessageSquare } from "lucide-react";

import { Faq10 } from "@/components/marketing/faq10";
import { Help1 } from "@/components/marketing/help1";
import { SupportForm } from "@/components/marketing/support-form";
import { MARKETING_SUPPORT_CHANNELS } from "@/lib/marketing/site-config";

export const metadata: Metadata = {
  title: "Support",
  description: "Get help with Blueprint. Browse community channels, FAQs, or submit a request.",
  robots: { index: false, follow: false },
};

export default function SupportPage() {
  return (
    <>
      <Help1
        title="Support"
        description="Browse community channels, find answers in the FAQ, or submit a request below."
        categories={[
          {
            icon: <MessageSquare className="size-5" />,
            title: MARKETING_SUPPORT_CHANNELS.discord.label,
            description: "Chat with the Blueprint community in real time.",
            articles: 0,
          },
          {
            icon: <ExternalLink className="size-5" />,
            title: MARKETING_SUPPORT_CHANNELS.githubDiscussions.label,
            description: "Ask questions and share ideas with the community.",
            articles: 0,
          },
          {
            icon: <ExternalLink className="size-5" />,
            title: MARKETING_SUPPORT_CHANNELS.githubIssues.label,
            description: "Report bugs and track known issues.",
            articles: 0,
          },
        ]}
        popularTopics={[
          { title: "Getting started guide", href: "/docs/getting-started" },
          { title: "How to configure Supabase locally", href: "/docs/getting-started" },
          { title: "Understanding RLS policies", href: "/docs/auth" },
          { title: "Deploy to Vercel", href: "/docs/deployment" },
          { title: "Customize the design system", href: "/docs/architecture" },
          { title: "Fork checklist", href: "/docs/getting-started" },
        ]}
      />
      <Faq10 />
      <SupportForm />
    </>
  );
}
