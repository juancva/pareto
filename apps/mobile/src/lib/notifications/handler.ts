/**
 * Foreground notification handler.
 *
 * Called once at module load (imported by register.ts and app layout).
 * Determines how notifications are displayed when the app is in the foreground.
 */
import * as Notifications from "expo-notifications";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});
