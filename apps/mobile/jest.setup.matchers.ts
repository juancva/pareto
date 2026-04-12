// Loaded after test framework (expect + beforeEach are available).
// Adds RNTL custom matchers like toBeOnTheScreen().
import "@testing-library/react-native/build/matchers/extend-expect";

// Reset in-memory stores between tests to prevent state leaks.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { __resetStore } = require("expo-secure-store");
beforeEach(() => { __resetStore(); });
