export const appSettingsKeys = {
  all: ["app-settings"] as const,
  public: ["app-settings", "public"] as const,
  byKey: (key: string) => [...appSettingsKeys.all, key] as const,
};
