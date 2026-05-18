/**
 * Auth error screen (Pareto mobile).
 *
 * Parity with web `/(auth)/error`. Generic error landing for deep-link auth
 * failures: expired magic links, invalid OAuth codes, server errors. Reads
 * `error`, `reason`, or `error_code` from route params and maps to a friendly
 * message; falls back to a generic message if none match.
 *
 * Today no mobile flow redirects here automatically (each form handles its
 * own errors inline). The route is provided for parity so forks that wire
 * deep-link error handling have a stable target.
 */
import { Link, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Text } from "@/components/ui/text";

const ERROR_MESSAGES: Record<string, string> = {
  "Email link is invalid or has expired": "Your link has expired. Please request a new one.",
  access_denied: "Access was denied. Please try signing in again.",
  otp_expired: "Your confirmation link has expired. Please request a new one.",
  "otp-failed": "Your confirmation link is invalid or has expired. Please request a new one.",
  "invalid-params": "The link you followed is missing required parameters. Please request a new one.",
  server_error: "A server error occurred. Please try again.",
};

export default function AuthErrorScreen() {
  const params = useLocalSearchParams<{ error?: string; reason?: string; error_code?: string }>();
  const code = params.reason ?? params.error_code ?? params.error;
  const message =
    (code ? ERROR_MESSAGES[code] : undefined) ?? "An unexpected error occurred. Please try again.";

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-1 justify-center px-6">
        <View className="flex flex-col gap-6">
          <View className="flex flex-col gap-2">
            <Text className="text-2xl font-bold text-foreground">Sorry, something went wrong</Text>
            <Text className="text-muted-foreground">{message}</Text>
          </View>
          <Link href="/(auth)/login">
            <Text className="text-sm text-primary">Back to sign in</Text>
          </Link>
        </View>
      </View>
    </SafeAreaView>
  );
}
