"use client";

import { useId, useState } from "react";
import { useAppSettings } from "@repo/hooks";
import { SettingToggle } from "@/components/admin/setting-toggle";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { type EmailInUse, emailTemplate, type EmailTemplate } from "@/lib/emails/email-templates";
import { parseBooleanSetting } from "@/lib/settings/flags";

const STATE = "text-muted-foreground text-xs";
const REQUIRED = "This email is required. It cannot be turned off.";

export function SendSwitch({ email }: { email: EmailInUse }) {
  const { send_setting, name } = emailTemplate(email.key);
  const label = `Send ${email.written.name}`;
  return (
    <div className="flex flex-col-reverse items-end gap-1 sm:flex-row sm:items-center sm:justify-end sm:gap-2">
      {send_setting ? (
        <OptionalSend settingKey={send_setting} label={label} catalogName={name} />
      ) : (
        <RequiredSend label={label} />
      )}
    </div>
  );
}

function RequiredSend({ label }: { label: string }) {
  const reasonId = useId();
  const [isReasonOpen, setIsReasonOpen] = useState(false);

  return (
    <>
      <span className={STATE}>On</span>
      <span id={reasonId} hidden>
        {REQUIRED}
      </span>
      <Tooltip open={isReasonOpen} onOpenChange={setIsReasonOpen}>
        <TooltipTrigger asChild>
          <span
            className="inline-flex"
            onClick={(event) => {
              event.preventDefault();
              setIsReasonOpen(true);
            }}
          >
            <Switch
              checked
              aria-disabled
              aria-label={label}
              aria-describedby={reasonId}
              className="cursor-not-allowed opacity-50"
            />
          </span>
        </TooltipTrigger>
        <TooltipContent align="end">{REQUIRED}</TooltipContent>
      </Tooltip>
    </>
  );
}

interface OptionalSendProps {
  settingKey: NonNullable<EmailTemplate["send_setting"]>;
  label: string;
  catalogName: string;
}

function OptionalSend({ settingKey, label, catalogName }: OptionalSendProps) {
  const setting = useAppSettings().data?.find(({ key }) => key === settingKey);
  if (!setting) return <span className={STATE}>Not available</span>;
  return (
    <>
      <span className={STATE}>{parseBooleanSetting(setting.value) ? "On" : "Off"}</span>
      <SettingToggle
        settingKey={settingKey}
        setting={setting}
        aria-label={label}
        texts={{
          on: `${catalogName} email turned on.`,
          off: `${catalogName} email turned off.`,
          failed: `Could not update ${catalogName.toLowerCase()} email`,
        }}
      />
    </>
  );
}
