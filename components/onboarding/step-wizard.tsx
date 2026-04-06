"use client";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

export interface WizardStep {
  id: string;
  title: string;
  description?: string;
}

export interface StepWizardProps {
  steps: WizardStep[];
  /** 0-indexed current step */
  currentStep: number;
  onNext: () => void;
  onBack: () => void;
  onSkip?: () => void;
  onComplete: () => void;
  isCompleting?: boolean;
  children: React.ReactNode;
}

/**
 * Generic multi-step wizard shell with progress bar, navigation, and skip.
 * No business logic: the parent owns step content and actions.
 */
export function StepWizard({
  steps,
  currentStep,
  onNext,
  onBack,
  onSkip,
  onComplete,
  isCompleting = false,
  children,
}: StepWizardProps) {
  const isFirst = currentStep === 0;
  const isLast = currentStep === steps.length - 1;
  const progress = steps.length > 1 ? (currentStep / (steps.length - 1)) * 100 : 100;
  const step = steps[currentStep];

  return (
    <div className="flex flex-col gap-6">
      {/* Progress */}
      <div className="flex flex-col gap-2">
        <Progress value={progress} className="h-1.5" />
        <p className="text-muted-foreground text-xs">
          Step {currentStep + 1} of {steps.length}
        </p>
      </div>

      {/* Header */}
      <div className="flex flex-col gap-1">
        <h2 className="text-lg leading-none font-semibold tracking-tight">{step.title}</h2>
        {step.description && <p className="text-muted-foreground text-sm">{step.description}</p>}
      </div>

      {/* Content */}
      <div className="min-h-[200px]">{children}</div>

      {/* Footer */}
      <div className="flex items-center justify-between gap-2">
        <div>
          {onSkip && !isLast && (
            <Button type="button" variant="ghost" onClick={onSkip} disabled={isCompleting}>
              Skip
            </Button>
          )}
        </div>
        <div className="flex gap-2">
          {!isFirst && (
            <Button type="button" variant="outline" onClick={onBack} disabled={isCompleting}>
              Back
            </Button>
          )}
          {isLast ? (
            <Button type="button" onClick={onComplete} disabled={isCompleting}>
              {isCompleting ? "Finishing..." : "Get started"}
            </Button>
          ) : (
            <Button type="button" onClick={onNext}>
              Next
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
