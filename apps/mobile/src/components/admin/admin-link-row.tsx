/**
 * AdminLinkRow: card-styled tappable row for admin navigation entries.
 *
 * Used in the mobile Account screen to expose admin section shortcuts.
 * Composable with any lucide-react-native icon.
 */
import type { LucideIcon } from "lucide-react-native";
import { Pressable } from "react-native";

import { Text } from "@/components/ui/text";

interface AdminLinkRowProps {
  icon: LucideIcon;
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
}

export function AdminLinkRow({ icon: Icon, label, accessibilityLabel, onPress }: AdminLinkRowProps) {
  return (
    <Pressable
      onPress={onPress}
      className="min-h-11 flex flex-row items-center gap-3 rounded-xl bg-card p-4 active:opacity-70"
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <Icon size={18} className="text-muted-foreground" />
      <Text className="flex-1 font-medium text-card-foreground">{label}</Text>
    </Pressable>
  );
}
