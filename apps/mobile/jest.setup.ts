// Centralized mocks for native modules and workspace packages.
// Individual mock implementations live in __mocks__/ (auto-resolved by Jest).
// Note: extend-expect is loaded via setupFilesAfterEnv in jest.config.js.

jest.mock("@pareto/db");
jest.mock("expo-secure-store");
jest.mock("expo-notifications");
jest.mock("expo-auth-session");
jest.mock("expo-web-browser");
jest.mock("expo-linking");
jest.mock("expo-constants");
jest.mock("expo-device");
jest.mock("expo-router");
jest.mock("@/lib/observability", () => ({
  reportError: jest.fn(),
  trackEvent: jest.fn(),
}));
jest.mock("@/lib/auth-context", () => ({
  useAuth: jest.fn(() => ({
    session: { user: { id: "test-user-id", email: "test@example.com" } },
    signOut: jest.fn(),
  })),
}));

// AsyncStorage: mock the native module so tests calling AsyncStorage.removeItem
// (e.g. clearPersistedCache on SIGNED_OUT) do not throw
// "AsyncStorageError: Native module is null".
jest.mock("@react-native-async-storage/async-storage", () => {
  // Use the official in-memory mock from the package. The export is an ES-module
  // shim so the default property holds the actual AsyncStorage implementation.
  const mock = require("@react-native-async-storage/async-storage/jest");
  return mock.default ?? mock;
});

