import { expect, it, vi } from "vitest";
import { act, fireEvent, screen } from "@testing-library/react";
import { createRoot } from "react-dom/client";

vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));

import GlobalError from "@/app/global-error";
import { reportError } from "@/lib/observability";

it("shows the reference of a crash of the root layout, which the server reported, and offers Try again", async () => {
  const crash = Object.assign(new Error("raw detail"), { digest: "3141592653" });
  const retry = vi.fn();
  await act(async () => createRoot(document).render(<GlobalError error={crash} retry={retry} />));

  expect(document.documentElement).toHaveAttribute("lang", "en");
  expect(screen.getByRole("alert")).toHaveTextContent("Reference: 3141592653");
  expect(document.body).not.toHaveTextContent("raw detail");
  expect(reportError).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(retry).toHaveBeenCalledOnce();
});
