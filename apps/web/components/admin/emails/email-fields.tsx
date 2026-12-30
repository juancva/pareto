import type { ReactNode } from "react";

import { WrittenProblem } from "@/components/rich-text/written-problem";
import { EmailTextEditor, VariableLineEditor } from "@/components/rich-text-editor";
import { TextField } from "@/components/text-field";
import { Label } from "@/components/ui/label";
import {
  type EmailKey,
  emailTemplate,
  nameProblem,
  variablesOf,
} from "@/lib/emails/email-templates";
import type { useEmailForm } from "@/lib/hooks/use-email-form";
import type { useVariableTarget } from "@/lib/hooks/use-variable-target";

interface EmailFieldsProps {
  emailKey: EmailKey;
  form: ReturnType<typeof useEmailForm>;
  target: ReturnType<typeof useVariableTarget>;
  picker: ReactNode;
}

export function EmailFields({ emailKey, form, target, picker }: EmailFieldsProps) {
  const { written, change, problemsOf } = form;
  const subjectProblem = problemsOf("subject").join(" ");
  const { action } = emailTemplate(emailKey);

  return (
    <>
      <TextField
        id="email-name"
        label="Template name"
        hint="Only admins see this name."
        value={written.name}
        error={nameProblem(written.name) ?? undefined}
        onChange={({ target }) => change({ name: target.value })}
      />
      <div className="grid gap-2">
        <Label asChild>
          <span>Subject</span>
        </Label>
        <div className="border-input focus-within:border-ring focus-within:ring-ring/50 has-aria-[invalid=true]:border-destructive rounded-md border shadow-xs focus-within:ring-[3px]">
          <VariableLineEditor
            label="Subject"
            className="*:px-2.5 *:py-2"
            value={written.subject}
            problemId="email-subject-problem"
            isInvalid={subjectProblem !== ""}
            variables={variablesOf(emailKey, "subject")}
            onChange={(subject) => change({ subject })}
            onFocus={target.onFocus("subject")}
          />
        </div>
        <WrittenProblem id="email-subject-problem">{subjectProblem}</WrittenProblem>
      </div>
      <div className="grid grid-cols-1 gap-2">
        <div className="flex min-h-8 items-center justify-between gap-2">
          <p className="text-sm font-medium">Text</p>
          {picker}
        </div>
        <EmailTextEditor
          action={action}
          label="Text of the email"
          content={written.body}
          problemId="email-body-problem"
          variables={variablesOf(emailKey, "body")}
          button={{
            value: written.button_label ?? "",
            variables: variablesOf(emailKey, "button_label"),
            problem: problemsOf("button_label").join(" "),
            onChange: (button_label) => change({ button_label }),
            onFocus: target.onFocus("button_label"),
            ownLink:
              action === "own"
                ? {
                    address: written.button_url ?? "",
                    problem: problemsOf("button_url")[0] ?? null,
                    onChange: (button_url) => change({ button_url }),
                  }
                : null,
          }}
          onChange={(body) => change({ body })}
          onReady={target.setText}
          onFocus={target.onFocus("body")}
        />
        <WrittenProblem id="email-body-problem">{problemsOf("body").join(" ")}</WrittenProblem>
        <p className="text-muted-foreground text-xs">
          Type{" "}
          <kbd className="bg-muted text-foreground rounded border px-1.5 py-0.5 font-mono">
            {"{"}
          </kbd>{" "}
          where you want a variable, or pick it in Variables.
        </p>
      </div>
    </>
  );
}
