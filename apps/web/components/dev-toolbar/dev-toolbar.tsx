"use client";

import { useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { FormAlert } from "@/components/form-alert";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { FIRST_VIEW } from "@/lib/dev-toolbar/devices";
import { useTellAddress } from "@/lib/dev-toolbar/framed-address";
import { SIGNED_OUT, type TestUserChoice } from "@/lib/dev-toolbar/test-user-choice";
import { TEST_USERS } from "@/lib/dev-toolbar/test-users";
import { useChangeUser } from "@/lib/dev-toolbar/use-change-user";
import { useDeviceView } from "@/lib/dev-toolbar/use-device-view";
import { useSessionEmail } from "@/lib/dev-toolbar/use-session-email";
import { DeviceFrame } from "./device-frame";
import { DevicesButton, ToolbarButton } from "./toolbar-button";
import { ToolbarFooter } from "./toolbar-footer";
import { UserThenScreen } from "./user-then-screen";

const ROOM_BELOW_THE_LAST_CONTROL_OF_THE_PAGE =
  "#main-content.overflow-y-auto { padding-bottom: 4.5rem; scroll-padding-bottom: 4.5rem }";

export function DevToolbar() {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const ownAddress = query ? `${pathname}?${query}` : pathname;
  const email = useSessionEmail();
  const { openAs, isChanging, problem, forgetProblem } = useChangeUser();
  const devices = useRef<HTMLButtonElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const { view, changeView, framedAddress, setFramedAddress } = useDeviceView();
  const isInsideTheDeviceFrame = window.self !== window.top;
  useTellAddress(ownAddress, isInsideTheDeviceFrame);
  if (isInsideTheDeviceFrame || email === undefined) return null;

  const address = (view && framedAddress) ?? ownAddress;
  const current = email === null ? SIGNED_OUT : TEST_USERS.find((user) => user.email === email);
  const openScreen = (choice: TestUserChoice, destination: string) => {
    if (choice === current) window.location.assign(destination);
    else openAs({ choice, address: destination, framedPage: frame.current?.contentWindow });
  };
  const backToTheButton = (event: Event) => {
    event.preventDefault();
    devices.current?.focus();
  };

  const toolbar = (
    <div className="fixed right-4 bottom-4 z-40 flex max-w-[calc(100vw-2rem)] gap-2">
      <DevicesButton
        ref={devices}
        aria-pressed={view !== null}
        disabled={isChanging}
        onClick={() => changeView(view ? null : FIRST_VIEW)}
      />
      <Popover modal={view !== null} open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <ToolbarButton email={email} address={address} isChanging={isChanging} />
        </PopoverTrigger>
        <PopoverContent
          aria-label="Dev toolbar"
          aria-busy={isChanging}
          side="top"
          align="end"
          collisionPadding={16}
          className="max-h-(--radix-popover-content-available-height) w-120 max-w-[calc(100vw-2rem)] gap-0 overflow-y-auto p-0"
        >
          <UserThenScreen
            current={current}
            address={address}
            isChanging={isChanging}
            onOpen={openScreen}
            onBack={forgetProblem}
          />
          {problem && (
            <div className="px-5 pb-4">
              <FormAlert message={problem} />
            </div>
          )}
          <ToolbarFooter />
        </PopoverContent>
      </Popover>
    </div>
  );

  return (
    <>
      <style>{ROOM_BELOW_THE_LAST_CONTROL_OF_THE_PAGE}</style>
      {view ? (
        <DeviceFrame
          frame={frame}
          view={view}
          toolbar={toolbar}
          onChange={changeView}
          onAddress={setFramedAddress}
          onClose={() => changeView(null)}
          onCloseAutoFocus={backToTheButton}
        />
      ) : (
        toolbar
      )}
    </>
  );
}
