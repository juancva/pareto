// vendor block — pre-existing lint issue, not introduced by this project
import { MessageCircleQuestion } from "lucide-react";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { cn } from "@blueprint/utils";

const DATA = [
  {
    id: "fork-blueprint",
    question: "How do I fork Blueprint?",
    answer:
      "Visit the Blueprint GitHub repository, click Fork, and clone your fork locally. Run pnpm dev:start for the full local setup (Docker, Supabase, dev server). See the getting-started docs for step-by-step instructions.",
  },
  {
    id: "supabase-plan",
    question: "Which Supabase plan do I need?",
    answer:
      "The free Supabase plan is sufficient for development and most small projects. For production with custom domains, edge functions, and higher usage limits, the Pro plan is recommended.",
  },
  {
    id: "commercial-use",
    question: "Can I use Blueprint commercially?",
    answer:
      "Yes. Blueprint is open-source and MIT-licensed. You can use it for commercial projects, modify it freely, and ship it as a product without restrictions.",
  },
  {
    id: "customize-design",
    question: "How do I customize the design system?",
    answer:
      "Blueprint uses shadcn/ui with OKLCH color tokens. Run pnpm dlx shadcn@latest init --preset b1Z5tkzpI (blue) or bIkeymG (neutral) to change the palette. Edit CSS variables in app/globals.css for fine-grained control.",
  },
  {
    id: "mobile-support",
    question: "Is there mobile app support?",
    answer:
      "A React Native (Expo) app is on the roadmap as part of the monorepo migration. The current blueprint ships Next.js only. Follow the changelog to track when mobile support lands.",
  },
];

interface Faq10Props {
  className?: string;
}

const Faq10 = ({ className }: Faq10Props) => {
  return (
    <section className={cn("py-32", className)}>
      <div className="border-y">
        <div className="container flex flex-col gap-6 border-x py-4 max-lg:border-x lg:py-8">
          <Badge
            variant="outline"
            className="bg-card w-fit gap-1 px-3 text-sm font-normal tracking-tight shadow-sm"
          >
            <MessageCircleQuestion className="size-4" />

            <span>FAQ</span>
          </Badge>
          <h2 className="text-3xl leading-tight tracking-tight md:text-4xl lg:text-6xl">
            Everything You Need to Know
          </h2>
          <p className="text-muted-foreground max-w-xl tracking-tight">
            Looking for quick answers? Check out our <span className="underline">FAQ section</span>.
          </p>
        </div>
      </div>

      <div className="container">
        <div className="mx-auto max-w-3xl pt-8 pb-4 md:pb-8 lg:pt-16 lg:pb-12">
          <Accordion type="single" collapsible className="space-y-4">
            {DATA.map((item) => (
              <AccordionItem
                key={item.id}
                value={item.id}
                className="text-primary rounded-lg border px-6 data-[state=open]:pb-2"
              >
                <AccordionTrigger className="py-5 text-start text-base tracking-tight">
                  {item.question}
                </AccordionTrigger>
                <AccordionContent className="text-muted-foreground text-base tracking-tight">
                  {item.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </div>
      <div className="h-8 w-full border-y md:h-12 lg:h-28">
        <div className="container h-full w-full border-x"></div>
      </div>
    </section>
  );
};

export { Faq10 };
