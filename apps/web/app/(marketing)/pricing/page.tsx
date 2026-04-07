import type { Metadata } from "next";

import { Faq1 } from "@/components/marketing/faq1";
import { Pricing28 } from "@/components/marketing/pricing28";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Blueprint is open-source and free to fork. Replace these placeholder tiers with your own pricing when you launch.",
  robots: { index: false, follow: false },
};

export default function PricingPage() {
  return (
    <>
      <Pricing28 />
      <Faq1
        heading="Pricing FAQ"
        items={[
          {
            id: "faq-1",
            question: "What is included in the free tier?",
            answer:
              "The free tier gives you full access to the Blueprint source code on GitHub. Fork it, run it locally, and ship your app. Everything in the boilerplate is included at no cost.",
          },
          {
            id: "faq-2",
            question: "Can I upgrade or change plans later?",
            answer:
              "Yes. These tiers are placeholders for your own pricing model. When you fork Blueprint, you define the tiers and upgrade paths that make sense for your product.",
          },
          {
            id: "faq-3",
            question: "Do you offer refunds?",
            answer:
              "This is a placeholder pricing page. Define your own refund policy when you fork Blueprint and configure your payment provider (e.g., Stripe).",
          },
          {
            id: "faq-4",
            question: "What payment methods are supported?",
            answer:
              "Blueprint ships with Stripe integration ready to configure. You can support cards, bank transfers, and any other methods Stripe offers once you wire in your API keys.",
          },
          {
            id: "faq-5",
            question: "Do you offer a custom plan?",
            answer:
              "The Enterprise tier is a placeholder for custom arrangements. Replace it with your own enterprise offering or remove it if it does not apply to your product.",
          },
        ]}
      />
    </>
  );
}
