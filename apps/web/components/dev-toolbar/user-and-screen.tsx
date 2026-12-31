import { useState } from "react";
import { SIGNED_OUT, type TestUserChoice } from "@/lib/dev-toolbar/test-user-choice";
import { ScreensColumn } from "./screens-column";
import { UsersColumn } from "./users-column";

interface UserAndScreenProps {
  current: TestUserChoice | undefined;
  address: string;
  isChanging: boolean;
  onOpen: (choice: TestUserChoice, address: string) => void;
}

export function UserAndScreen({ current, address, isChanging, onOpen }: UserAndScreenProps) {
  const [selected, setSelected] = useState<TestUserChoice>(current ?? SIGNED_OUT);

  return (
    <fieldset
      disabled={isChanging}
      className="grid min-w-0 divide-y sm:grid-cols-[minmax(0,1.14fr)_minmax(0,1fr)] sm:divide-x sm:divide-y-0"
    >
      <UsersColumn current={current} selected={selected} onSelect={setSelected} />
      <ScreensColumn
        key={selected === SIGNED_OUT ? SIGNED_OUT : selected.id}
        choice={selected}
        isCurrentUser={selected === current}
        address={address}
        onOpen={(destination) => onOpen(selected, destination)}
      />
    </fieldset>
  );
}
