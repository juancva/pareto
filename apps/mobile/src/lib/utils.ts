/**
 * Re-export cn() from the canonical cross-platform package.
 * This shim exists so react-native-reusables vendor components
 * (components/ui/*.tsx) can continue using the @/lib/utils alias.
 * Do NOT add new logic here; extend @pareto/utils instead.
 */
export { cn } from "@pareto/utils";
