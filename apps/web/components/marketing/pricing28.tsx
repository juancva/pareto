// vendor block — pre-existing lint issue, not introduced by this project
"use client";

import type { LucideIcon } from "lucide-react";
import {
  Bell,
  Check,
  Key,
  Lock,
  Mail,
  Shield,
  ShieldCheck,
  Star,
  UserCheck,
  UserCog,
  Users,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@blueprint/utils";

// Interface for Pricing Package Data
interface PricingPackage {
  title: string;
  price: string;
  description: string;
  features: {
    title: string;
    items: { icon: LucideIcon; text: string }[];
  }[];
  cta: string;
  isPopular?: boolean;
}

interface Pricing28Props {
  className?: string;
}

const Pricing28 = ({ className }: Pricing28Props) => {
  // Pricing packages data — replace prices and feature lists when forking
  const packages: PricingPackage[] = [
    {
      title: "Free",
      price: "$0",
      description: "Get started at no cost",
      cta: "Fork Blueprint",
      features: [
        {
          title: "Access",
          items: [
            { icon: Check, text: "Full source code on GitHub" },
            { icon: ShieldCheck, text: "Auth & session management" },
            { icon: Key, text: "Row-level security (RLS)" },
            { icon: Users, text: "Up to N users" },
          ],
        },
        {
          title: "Support",
          items: [
            { icon: Mail, text: "Community Discord" },
            { icon: Shield, text: "GitHub Discussions" },
          ],
        },
      ],
    },
    {
      title: "Pro",
      price: "\u2014",
      description: "Set your own price when forking",
      cta: "Get Pro",
      isPopular: true,
      features: [
        {
          title: "Everything in Free, plus",
          items: [
            { icon: Check, text: "Unlimited users" },
            { icon: ShieldCheck, text: "Audit logs" },
            { icon: Bell, text: "Email support" },
            { icon: UserCheck, text: "Role-based access control" },
            { icon: Star, text: "Priority feature requests" },
          ],
        },
        {
          title: "Support",
          items: [
            { icon: Mail, text: "Email + chat support" },
            { icon: Bell, text: "Faster response times" },
          ],
        },
      ],
    },
    {
      title: "Enterprise",
      price: "Custom",
      description: "For teams with specific requirements",
      cta: "Contact us",
      features: [
        {
          title: "Everything in Pro, plus",
          items: [
            { icon: Check, text: "SSO / SAML" },
            { icon: ShieldCheck, text: "Custom SLA" },
            { icon: UserCog, text: "Dedicated onboarding" },
            { icon: Lock, text: "Private fork support" },
            { icon: Star, text: "Custom integrations" },
          ],
        },
        {
          title: "Support",
          items: [
            { icon: Bell, text: "24/7 priority support" },
            { icon: Mail, text: "Dedicated account manager" },
          ],
        },
      ],
    },
  ];

  return (
    <section className={cn("py-32", className)}>
      <div className="container">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="mb-3 text-4xl font-semibold lg:text-5xl">Pricing</h2>
          <p className="text-muted-foreground mb-4 lg:text-lg">
            Replace these placeholder tiers with your own pricing when forking.
          </p>
        </div>

        {/* Pricing Packages */}
        <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {packages.map((pkg, idx) => (
            <div key={idx} className="rounded-2xl border p-6">
              <div className="flex h-full flex-col justify-between gap-5">
                <div>
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-xl">{pkg.title}</h3>
                    {pkg.isPopular && <Badge>Popular</Badge>}
                  </div>
                  <div className="mb-2 flex items-center gap-2">
                    <span className="text-5xl font-semibold">{pkg.price}</span>
                  </div>
                  <p className="text-muted-foreground text-sm">{pkg.description}</p>
                  <Button type="button" className="mt-6 min-h-11 w-full rounded-full">
                    {pkg.cta}
                  </Button>
                  <div className="mt-6">
                    {pkg.features.map((feature, i) => (
                      <div key={i} className="mb-6">
                        <h4 className="text-muted-foreground mb-3 text-sm font-medium">
                          {feature.title}
                        </h4>
                        <ul className="flex flex-col gap-3">
                          {feature.items.map((item, j) => (
                            <li key={j} className="flex gap-2">
                              <item.icon className="text-primary mt-1 size-4 shrink-0" />
                              {item.text}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="text-muted-foreground mt-8 flex items-center justify-center gap-2">
          <Lock className="size-4" />
          <span className="text-sm">Replace these tiers with your own pricing when forking.</span>
        </div>
      </div>
    </section>
  );
};

export { Pricing28 };
