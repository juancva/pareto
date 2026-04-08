import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Merges Tailwind CSS class names using clsx and tailwind-merge.
 * Used by react-native-reusables components (NativeWind variant).
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
