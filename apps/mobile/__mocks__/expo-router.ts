export const useRouter = jest.fn(() => ({
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  canGoBack: jest.fn(() => false),
}));

export const useLocalSearchParams = jest.fn(() => ({}));
export const useSegments = jest.fn(() => []);
export const usePathname = jest.fn(() => "/");
export const Link = jest.fn(({ children }: { children: React.ReactNode }) => children);
export const Stack = { Screen: jest.fn(() => null) };
export const Redirect = jest.fn(() => null);
