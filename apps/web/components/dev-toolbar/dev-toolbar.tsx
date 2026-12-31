"use client";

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
import { ToolbarFooter } from "./toolbar-footer";
import { UserAndScreen } from "./user-and-screen";

const ROOM_BELOW_THE_LAST_CONTROL_OF_THE_PAGE =
  "#main-content.overflow-y-auto { padding-bottom: 4.5rem; scroll-padding-bottom: 4.5rem }";

function NameOfCurrentUser({ email }: { email: string }) {
  const { data: profile } = useProfile();
  return profile?.firstName || email;
}

function useAddress(): string {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  return query ? `${pathname}?${query}` : pathname;
}

export function DevToolbar() {
  const email = useSessionEmail();
  const address = useAddress();
  const { openAs, isChanging, problem } = useChangeUser();
  if (email === undefined) return null;

  const current = email === null ? SIGNED_OUT : TEST_USERS.find((user) => user.email === email);
  const open = (choice: TestUserChoice, destination: string) => {
    if (choice === current) window.location.assign(destination);
    else openAs({ choice, address: destination });
  };

  return (
    <Popover>
      <style>{ROOM_BELOW_THE_LAST_CONTROL_OF_THE_PAGE}</style>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className="fixed right-4 bottom-4 z-40 h-10 max-w-[calc(100vw-2rem)] rounded-full shadow-lg"
        >
          <span className="sr-only">Change user or screen:</span>
          <span className="truncate">
            {email === null ? SIGNED_OUT : <NameOfCurrentUser email={email} />}
          </span>
          <span className="text-muted-foreground hidden truncate font-normal sm:inline-block">
            {screenAt(address)?.label ?? address}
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
        className="max-h-(--radix-popover-content-available-height) w-[47.5rem] max-w-[calc(100vw-2rem)] gap-0 overflow-y-auto p-0"
      >
        <UserAndScreen current={current} address={address} isChanging={isChanging} onOpen={open} />
        {problem && (
          <div className="p-4">
            <FormAlert message={problem} />
          </div>
        )}
        <ToolbarFooter />
      </PopoverContent>
    </Popover>
  );
}
