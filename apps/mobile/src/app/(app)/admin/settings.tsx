import { Info } from "lucide-react-native";
import React from "react";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Text } from "@/components/ui/text";

export default function AdminSettingsScreen() {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
      <View className="px-4 py-6">
        <View className="flex flex-col gap-5">
          <View className="flex flex-row items-start gap-3 rounded-xl bg-card p-4">
            <Info size={20} className="mt-0.5 text-muted-foreground" />
            <View className="min-w-0 flex-1">
              <Text className="font-medium text-card-foreground">
                App settings are managed on web
              </Text>
              <Text className="mt-1 text-sm text-muted-foreground">
                Visit the admin panel on the web app to manage app name,
                organization settings, and other configuration options.
              </Text>
            </View>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}
