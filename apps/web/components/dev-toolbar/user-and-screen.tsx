import { useState } from "react";
import { cn } from "@repo/utils";
import type { TestUserChoice } from "@/lib/dev-toolbar/test-user-choice";
import type { OpenAs } from "./refusal";
import { ScreensStep } from "./screens-step";
import { ScreenButton, UserButton } from "./toolbar-button";
import { ToolbarFooter } from "./toolbar-footer";
import { ToolbarPanel } from "./toolbar-panel";
import { UsersStep } from "./users-step";

type PanelName = "users" | "screens";

interface UserAndScreenProps {
  email: string | null;
  current: TestUserChoice | undefined;
  address: string;
  isModal: boolean;
  isChanging: boolean;
  problem: string | null;
  onForgetProblem: () => void;
  onOpen: OpenAs;
}

export function UserAndScreen({
  email,
  current,
  address,
  isModal,
  isChanging,
  problem,
  onForgetProblem,
  onOpen,
}: UserAndScreenProps) {
  const [openPanel, setOpenPanel] = useState<PanelName | null>(null);
  const panel = (name: PanelName) => ({
    isModal,
    isOpen: openPanel === name,
    isChanging,
    problem,
    onOpenChange: (isOpen: boolean) => {
      onForgetProblem();
      setOpenPanel((open) => (isOpen ? name : open === name ? null : open));
    },
  });
  const opensInOneClick = (name: PanelName) =>
    cn(openPanel !== null && openPanel !== name && "pointer-events-auto");
  const openUser: OpenAs = (choice, destination) => {
    if (choice === current) setOpenPanel(null);
    else onOpen(choice, destination);
  };

  return (
    <>
      <ToolbarPanel
        {...panel("users")}
        label="Test users"
        heightClassName="h-152"
        button={
          <UserButton email={email} isChanging={isChanging} className={opensInOneClick("users")} />
        }
      >
        <UsersStep current={current} address={address} onOpen={openUser} />
      </ToolbarPanel>
      <ToolbarPanel
        {...panel("screens")}
        label="Screens"
        heightClassName="h-(--radix-popover-content-available-height)"
        button={<ScreenButton address={address} className={opensInOneClick("screens")} />}
        footer={<ToolbarFooter />}
      >
        {current ? (
          <ScreensStep choice={current} address={address} onOpen={onOpen} />
        ) : (
          <p className="text-muted-foreground p-5">Choose a test user to see its screens.</p>
        )}
      </ToolbarPanel>
    </>
  );
}
