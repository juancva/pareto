import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { NavUserProfile } from "@/components/auth/nav-user-profile";

it("reads the email of a user without a name once", () => {
  render(
    <button type="button">
      <NavUserProfile
        user={{ firstName: null, lastName: null, email: "maria@example.test", avatarUrl: null }}
      />
    </button>,
  );
  expect(screen.getByRole("button", { name: "maria@example.test" })).toBeInTheDocument();
});
