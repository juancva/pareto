export const appSettingsKeys = {
  all: ["app-settings"] as const,
  byKey: (key: string) => [...appSettingsKeys.all, key] as const,
};
