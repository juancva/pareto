"use client";

import { useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ChevronsUpDownIcon } from "lucide-react";
import { useProfile } from "@repo/hooks";
import { FormAlert } from "@/components/form-alert";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SIGNED_OUT, useChangeUser } from "@/lib/dev-toolbar/use-change-user";
import { useSessionEmail } from "@/lib/dev-toolbar/use-session-email";
import { buildCrumbs } from "@/lib/navigation/breadcrumbs";
import { DeviceFrame } from "./device-frame";
import { ToolbarFooter } from "./toolbar-footer";
import { UsersColumn } from "./users-column";

const ROOM_BELOW_THE_LAST_CONTROL_OF_THE_PAGE =
  "#main-content.overflow-y-auto { padding-bottom: 4.5rem; scroll-padding-bottom: 4.5rem }";

function NameOfCurrentUser({ email }: { email: string }) {
  const { data: profile } = useProfile();
  return profile?.firstName || email;
}

export function DevToolbar() {
  const pathname = usePathname();
  const email = useSessionEmail();
  const { changeUser, isChanging, problem } = useChangeUser();
  const button = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [showsDevices, setShowsDevices] = useState(false);
  const isInsideTheDeviceFrame = window.self !== window.top;
  if (isInsideTheDeviceFrame || email === undefined) return null;

  const openDevices = () => {
    setIsOpen(false);
    setShowsDevices(true);
  };
  const backToTheButton = (event: Event) => {
    event.preventDefault();
    button.current?.focus();
  };

  return (
    <>
      <style>{ROOM_BELOW_THE_LAST_CONTROL_OF_THE_PAGE}</style>
      {showsDevices && (
        <DeviceFrame onClose={() => setShowsDevices(false)} onCloseAutoFocus={backToTheButton} />
      )}
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button
            ref={button}
            variant="outline"
            className="fixed right-4 bottom-4 z-40 h-10 max-w-[calc(100vw-2rem)] rounded-full shadow-lg"
          >
            <span className="sr-only">Change user:</span>
            <span className="truncate">
              {email === null ? SIGNED_OUT : <NameOfCurrentUser email={email} />}
            </span>
            <span className="text-muted-foreground hidden truncate font-normal first-letter:uppercase sm:inline-block">
              {buildCrumbs(pathname).at(-1)?.label ?? pathname}
            </span>
            <ChevronsUpDownIcon className="text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          aria-label="Dev toolbar"
          aria-busy={isChanging}
          side="top"
          align="end"
          collisionPadding={16}
          onCloseAutoFocus={(event) => showsDevices && event.preventDefault()}
          className="max-h-(--radix-popover-content-available-height) w-[25.5rem] max-w-[calc(100vw-2rem)] gap-0 overflow-y-auto p-0"
        >
          <UsersColumn currentEmail={email} isChanging={isChanging} onChoose={changeUser} />
          {problem && (
            <div className="px-4 pb-4">
              <FormAlert message={problem} />
            </div>
          )}
          <ToolbarFooter onDevices={openDevices} />
        </PopoverContent>
      </Popover>
    </>
  );
}
