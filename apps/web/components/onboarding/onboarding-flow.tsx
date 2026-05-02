"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Rocket, Palette, PartyPopper } from "lucide-react";
import { toast } from "@/components/ui/sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import { StepWizard, type WizardStep } from "@/components/onboarding/step-wizard";
import { BrandSettingsFields } from "@/components/admin/brand-settings-fields";
import { completeOnboardingAction } from "@/lib/actions/onboarding";
import { updateBrandSettingsAction } from "@/lib/actions/brand-settings";
import { DEFAULT_BRAND_SETTINGS, type BrandSettings } from "@/types/brand-settings";
import { runOnboardingCompletion } from "@/lib/onboarding/run-completion";

interface OnboardingFlowProps {
  open: boolean;
  /** True when the current user is an admin. Determines if brand settings are persisted on complete. */
  isAdmin: boolean;
}

const STEPS: WizardStep[] = [
  {
    id: "welcome",
    title: "Welcome to your workspace",
    description: "Let's get set up in a few quick steps.",
  },
  {
    id: "brand",
    title: "Make it yours",
    description: "Customize your app's look. You can change this anytime in Settings.",
  },
  {
    id: "done",
    title: "You're all set!",
    description: "Your workspace is ready.",
  },
];

function WelcomeStep() {
  return (
    <div className="flex flex-col gap-4">
      <div className="bg-muted/50 flex items-start gap-3 rounded-lg p-4">
        <Rocket className="text-primary mt-0.5 size-5 shrink-0" />
        <div>
          <p className="text-foreground text-sm font-medium">Personalize your brand</p>
          <p className="text-muted-foreground text-sm">
            Set your app name, colors, and font to match your identity.
          </p>
        </div>
      </div>
      <div className="bg-muted/50 flex items-start gap-3 rounded-lg p-4">
        <Palette className="text-primary mt-0.5 size-5 shrink-0" />
        <div>
          <p className="text-foreground text-sm font-medium">Everything is customizable</p>
          <p className="text-muted-foreground text-sm">
            You can always revisit these settings later from the admin panel.
          </p>
        </div>
      </div>
    </div>
  );
}

function DoneStep() {
  return (
    <div className="flex flex-col items-center gap-4 py-8 text-center">
      <div className="bg-primary/10 flex size-16 items-center justify-center rounded-full">
        <PartyPopper className="text-primary size-8" />
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-foreground text-sm font-medium">Your workspace is ready to go</p>
        <p className="text-muted-foreground text-sm">
          Explore your dashboard, invite team members, or dive into settings.
        </p>
      </div>
    </div>
  );
}

export function OnboardingFlow({ open, isAdmin }: OnboardingFlowProps) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [brand, setBrand] = useState<BrandSettings>({ ...DEFAULT_BRAND_SETTINGS });
  const [isCompleting, startCompleting] = useTransition();

  const handleComplete = () => {
    startCompleting(async () => {
      await runOnboardingCompletion({
        isAdmin,
        brand,
        updateBrand: updateBrandSettingsAction,
        complete: completeOnboardingAction,
        toastError: (msg) => toast.error(msg),
        onSuccess: () => router.refresh(),
      });
    });
  };

  const handleSkip = () => {
    startCompleting(async () => {
      await runOnboardingCompletion({
        isAdmin: false, // skip never persists brand settings
        brand,
        updateBrand: updateBrandSettingsAction,
        complete: completeOnboardingAction,
        toastError: (msg) => toast.error(msg),
        onSuccess: () => router.refresh(),
      });
    });
  };

  // Escape intentionally disabled: onboarding is required. Skip button is the keyboard exit path.
  return (
    <Dialog open={open} onOpenChange={() => {}} modal>
      <DialogContent showCloseButton={false} className="sm:max-w-lg">
        <VisuallyHidden>
          <DialogTitle>Onboarding</DialogTitle>
          <DialogDescription>
            Required setup. Use the Skip button to exit without completing all steps.
          </DialogDescription>
        </VisuallyHidden>
        <StepWizard
          steps={STEPS}
          currentStep={step}
          onNext={() => setStep((s) => Math.min(s + 1, STEPS.length - 1))}
          onBack={() => setStep((s) => Math.max(s - 1, 0))}
          onSkip={step < STEPS.length - 1 ? handleSkip : undefined}
          onComplete={handleComplete}
          isCompleting={isCompleting}
        >
          {step === 0 && <WelcomeStep />}
          {step === 1 && (
            <BrandSettingsFields
              appName={brand.appName}
              primaryColor={brand.primaryColor}
              fontFamily={brand.fontFamily}
              borderRadius={brand.borderRadius}
              logoPath={brand.logoPath}
              onAppNameChange={(v) => setBrand((b) => ({ ...b, appName: v }))}
              onPrimaryColorChange={(v) => setBrand((b) => ({ ...b, primaryColor: v }))}
              onFontFamilyChange={(v) => setBrand((b) => ({ ...b, fontFamily: v }))}
              onBorderRadiusChange={(v) => setBrand((b) => ({ ...b, borderRadius: v }))}
              onLogoPathChange={(v) => setBrand((b) => ({ ...b, logoPath: v }))}
              hidePreview
            />
          )}
          {step === 2 && <DoneStep />}
        </StepWizard>
      </DialogContent>
    </Dialog>
  );
}
