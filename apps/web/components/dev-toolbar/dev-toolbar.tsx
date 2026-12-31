"use client";

import { useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronsUpDownIcon } from "lucide-react";
import { useProfile } from "@repo/hooks";
import { FormAlert } from "@/components/form-alert";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { screenAt } from "@/lib/dev-toolbar/screens";
import { SIGNED_OUT, type TestUserChoice } from "@/lib/dev-toolbar/test-user-choice";
import { TEST_USERS } from "@/lib/dev-toolbar/test-users";
import { useChangeUser } from "@/lib/dev-toolbar/use-change-user";
import { useSessionEmail } from "@/lib/dev-toolbar/use-session-email";
import { DeviceFrame } from "./device-frame";
import { ToolbarFooter } from "./toolbar-footer";
import { UserThenScreen } from "./user-then-screen";

const ROOM_BELOW_THE_LAST_CONTROL_OF_THE_PAGE =
  "#main-content.overflow-y-auto { padding-bottom: 4.5rem; scroll-padding-bottom: 4.5rem }";

function NameOfCurrentUser({ email }: { email: string }) {
  const { data: profile } = useProfile();
  return profile?.firstName || email;
}

export function DevToolbar() {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const address = query ? `${pathname}?${query}` : pathname;
  const email = useSessionEmail();
  const { openAs, isChanging, problem, forgetProblem } = useChangeUser();
  const button = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [showsDevices, setShowsDevices] = useState(false);
  const isInsideTheDeviceFrame = window.self !== window.top;
  if (isInsideTheDeviceFrame || email === undefined) return null;

  const current = email === null ? SIGNED_OUT : TEST_USERS.find((user) => user.email === email);
  const screen = screenAt(address);
  const openScreen = (choice: TestUserChoice, destination: string) => {
    if (choice === current) window.location.assign(destination);
    else openAs({ choice, address: destination });
  };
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
            <span className="sr-only">Change user or screen:</span>
            <span className="truncate">
              {email === null ? SIGNED_OUT : <NameOfCurrentUser email={email} />}
            </span>
            <span className="text-muted-foreground hidden truncate font-normal sm:inline-block">
              {screen ? `${screen.area} › ${screen.label}` : pathname}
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
          className="max-h-(--radix-popover-content-available-height) w-[28rem] max-w-[calc(100vw-2rem)] gap-0 overflow-y-auto p-0"
        >
          <UserThenScreen
            current={current}
            address={address}
            isChanging={isChanging}
            onOpen={openScreen}
            onBack={forgetProblem}
          />
          {problem && (
            <div className="p-4">
              <FormAlert message={problem} />
            </div>
          )}
          <ToolbarFooter isChanging={isChanging} onDevices={openDevices} />
        </PopoverContent>
      </Popover>
    </>
  );
}
