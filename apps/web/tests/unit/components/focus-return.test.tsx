import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { TaskDialog } from "@/components/task-dialog";

type Kind = "task" | "confirm";

function Screen({ kind }: { kind: Kind }) {
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);
  return (
    <>
      <button onClick={() => setIsOpen(true)}>Open</button>
      {isOpen && kind === "task" && (
        <TaskDialog open title="Edit" description="A task" isBusy={false} onClose={close}>
          <input aria-label="Name" />
        </TaskDialog>
      )}
      {isOpen && kind === "confirm" && (
        <ConfirmDialog title="Delete?" verb="Delete" onConfirm={close} onClose={close}>
          It is gone for good.
        </ConfirmDialog>
      )}
    </>
  );
}

it.each<[Kind, string]>([
  ["task", "dialog"],
  ["confirm", "alertdialog"],
])("returns to the button that opened a %s dialog", async (kind, role) => {
  render(<Screen kind={kind} />);
  const opener = screen.getByRole("button", { name: "Open" });
  opener.focus();
  fireEvent.click(opener);
  fireEvent.keyDown(screen.getByRole(role), { key: "Escape" });
  await waitFor(() => expect(opener).toHaveFocus());
});
