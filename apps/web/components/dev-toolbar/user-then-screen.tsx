import { useState } from "react";
import type { TestUserChoice } from "@/lib/dev-toolbar/test-user-choice";
import { ScreensStep } from "./screens-step";
import { UsersStep } from "./users-step";

interface UserThenScreenProps {
  current: TestUserChoice | undefined;
  address: string;
  isChanging: boolean;
  onOpen: (choice: TestUserChoice, address: string) => void;
  onBack: () => void;
}

export function UserThenScreen({
  current,
  address,
  isChanging,
  onOpen,
  onBack,
}: UserThenScreenProps) {
  const [chosen, setChosen] = useState<TestUserChoice | null>(null);

  const backToUsers = () => {
    setChosen(null);
    onBack();
  };

  return (
    <fieldset disabled={isChanging} className="min-w-0">
      {chosen ? (
        <ScreensStep choice={chosen} address={address} onBack={backToUsers} onOpen={onOpen} />
      ) : (
        <UsersStep current={current} onChoose={setChosen} />
      )}
    </fieldset>
  );
}
