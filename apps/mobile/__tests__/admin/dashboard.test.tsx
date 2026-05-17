/**
 * @priority P1
 * @domain admin
 * @covers AdminDashboardScreen: renders welcome placeholder mirroring web /admin/dashboard
 */
import { render, screen } from "@testing-library/react-native";
import React from "react";

jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}));

import AdminDashboardScreen from "@/app/(app)/admin/dashboard";

describe("AdminDashboardScreen", () => {
  it("renders the admin dashboard placeholder copy", () => {
    render(<AdminDashboardScreen />);
    expect(screen.getByText("Dashboard")).toBeOnTheScreen();
    expect(
      screen.getByText(/welcome to the admin portal/i),
    ).toBeOnTheScreen();
  });
});
