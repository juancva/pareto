"use client";

import { useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { FIRST_VIEW } from "@/lib/dev-toolbar/devices";
import { useTellAddress } from "@/lib/dev-toolbar/framed-address";
import { SIGNED_OUT, type TestUserChoice } from "@/lib/dev-toolbar/test-user-choice";
import { TEST_USERS } from "@/lib/dev-toolbar/test-users";
import { useChangeUser } from "@/lib/dev-toolbar/use-change-user";
import { useDeviceView } from "@/lib/dev-toolbar/use-device-view";
import { useSessionEmail } from "@/lib/dev-toolbar/use-session-email";
import { DeviceFrame } from "./device-frame";
import { DevicesButton } from "./toolbar-button";
import { UserAndScreen } from "./user-and-screen";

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
      <UserAndScreen
        email={email}
        current={current}
        address={address}
        isModal={view !== null}
        isChanging={isChanging}
        problem={problem}
        onForgetProblem={forgetProblem}
        onOpen={openScreen}
      />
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
