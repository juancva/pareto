throw new Error(
  "@repo/ui is intentionally empty. " +
    "Web uses shadcn/ui in apps/web/components/ui. " +
    "Mobile uses react-native-reusables in apps/mobile/src/components/ui. " +
    "Shared design tokens live in @repo/config/tailwind/tokens. " +
    "See ADR-0060."
);
