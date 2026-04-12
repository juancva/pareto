"use client";

import { toast } from "sonner";

import { Help4 } from "@/components/marketing/help4";

const SupportForm = () => {
  // TODO: replace with your handler (Edge Function, Resend, GitHub Issues API, etc.)
  const handleSubmit = async () => {
    toast.info(
      "This form is not wired in the Blueprint template. See the fork checklist to connect it to your backend.",
    );
  };

  return (
    <Help4
      title="Submit a request"
      description="Not finding what you need? Send us a message and we will get back to you."
      onSubmit={handleSubmit}
    />
  );
};

export { SupportForm };
