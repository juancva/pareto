/**
 * @priority P1
 * @domain legal
 * @covers LegalPageScreen: invalid slug, loading, error, unpublished, published HTML rendering
 */
import { render, screen, fireEvent } from "@testing-library/react-native";
import React from "react";

const mockBack = jest.fn();
const mockRefetch = jest.fn();
let mockParams: { slug?: string } = { slug: "terms" };

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ back: mockBack, push: jest.fn(), replace: jest.fn() }),
  Stack: { Screen: () => null },
}));

jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock("lucide-react-native", () => ({
  FileText: () => null,
}));

const mockUseLegalPages = jest.fn();
jest.mock("@pareto/hooks", () => ({
  useLegalPages: () => mockUseLegalPages(),
}));

import LegalPageScreen from "@/app/(app)/legal/[slug]";

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { slug: "terms" };
  mockUseLegalPages.mockReturnValue({
    data: undefined,
    isLoading: true,
    error: null,
    refetch: mockRefetch,
  });
});

describe("LegalPageScreen", () => {
  it("renders not-found state for an invalid slug", () => {
    mockParams = { slug: "garbage" };
    render(<LegalPageScreen />);
    expect(screen.getByText("Page not found")).toBeOnTheScreen();
    fireEvent.press(screen.getByText("Go back"));
    expect(mockBack).toHaveBeenCalled();
  });

  it("renders loading state while fetching", () => {
    render(<LegalPageScreen />);
    expect(screen.getByLabelText("Loading page")).toBeOnTheScreen();
  });

  it("renders error state with retry when the query fails", () => {
    mockUseLegalPages.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error("boom"),
      refetch: mockRefetch,
    });
    render(<LegalPageScreen />);
    expect(screen.getByText("Could not load this page.")).toBeOnTheScreen();
    fireEvent.press(screen.getByLabelText("Retry loading page"));
    expect(mockRefetch).toHaveBeenCalled();
  });

  it("renders not-published placeholder when the slug has no published page", () => {
    mockUseLegalPages.mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
      refetch: mockRefetch,
    });
    render(<LegalPageScreen />);
    expect(screen.getByText("Not published yet")).toBeOnTheScreen();
  });

  it("renders title, updated date, and parsed HTML for a published page", () => {
    mockUseLegalPages.mockReturnValue({
      data: [
        {
          slug: "terms",
          title: "Terms of Service",
          contentHtml:
            "<h2>Welcome</h2><p>By using this service you agree to <strong>these terms</strong>.</p><ul><li>One</li><li>Two</li></ul>",
          isPublished: true,
          publishedAt: "2026-05-01T00:00:00.000Z",
          updatedAt: "2026-05-10T00:00:00.000Z",
          updatedBy: null,
        },
      ],
      isLoading: false,
      error: null,
      refetch: mockRefetch,
    });
    render(<LegalPageScreen />);
    expect(screen.getByText("Terms of Service")).toBeOnTheScreen();
    expect(screen.getByText("Welcome")).toBeOnTheScreen();
    expect(screen.getByText("these terms")).toBeOnTheScreen();
    expect(screen.getByText("One")).toBeOnTheScreen();
    expect(screen.getByText("Two")).toBeOnTheScreen();
    // Date format depends on the host locale; just assert the prefix is present.
    expect(screen.getByText(/Last updated/)).toBeOnTheScreen();
  });
});
