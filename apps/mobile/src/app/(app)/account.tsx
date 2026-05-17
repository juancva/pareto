/**
 * Account screen (authenticated) -- profile management.
 *
 * Parity with /portal/account on web:
 * - Edit first name, last name, timezone
 * - Upload avatar to Supabase Storage
 * - Sign out
 *
 * Uses @pareto/hooks useProfile + useUpdateProfile which talk to the
 * same get_my_profile / update_my_profile RPCs the web app uses.
 */
import { useProfile, useUpdateProfile } from "@pareto/hooks";
import { useRouter } from "expo-router";
import { LayoutDashboard, ScrollText, Settings, Shield } from "lucide-react-native";
import { Image } from "expo-image";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { FormError } from "@/components/forms/form-error";
import { FormField } from "@/components/forms/form-field";
import { FormInput } from "@/components/forms/form-input";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useAuth } from "@/lib/auth-context";
import { env } from "@/lib/env";
import { reportError, trackEvent } from "@/lib/observability";
import { pickAndUploadAvatar } from "@/lib/storage/avatar.native";

/**
 * Resolve a storage path (e.g. "uuid/avatar.webp") to a public URL.
 * Pass-through for already-absolute URLs.
 *
 * Constructs the URL directly from the Supabase URL env var instead of
 * instantiating a Supabase client (the avatars bucket is public).
 */
function resolveAvatarUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.includes("://")) return path;
  return `${env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1/object/public/avatars/${path}`;
}

/**
 * First visible glyph of a string (handles surrogate pairs, emoji).
 * Kept in sync with admin/users.tsx for consistent initials rendering.
 */
function firstGlyph(input: string | null | undefined): string {
  if (!input) return "";
  const iterator = input[Symbol.iterator]();
  const first = iterator.next();
  return first.done ? "" : first.value;
}

export default function AccountScreen() {
  const router = useRouter();
  const { session, signOut } = useAuth();
  const handleSignOutPress = useCallback(() => {
    Alert.alert(
      "Sign out",
      "You will need to sign in again to access your account.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Sign out", style: "destructive", onPress: () => { void signOut(); } },
      ],
    );
  }, [signOut]);
  const { data: profile, isLoading, error: profileError, refetch } = useProfile();
  const updateProfile = useUpdateProfile();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [timezone, setTimezone] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [avatarPending, setAvatarPending] = useState(false);
  // S6: bumped after each successful avatar save to force expo-image to
  // re-fetch from CDN even though the stable URL hasn't changed.
  const [avatarVersion, setAvatarVersion] = useState(0);
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const avatarUrl = useMemo(
    () => resolveAvatarUrl(profile?.avatarUrl),
    [profile?.avatarUrl],
  );
  // Guard: don't overwrite in-progress edits when the profile query refetches.
  const isEditingRef = useRef(false);
  // Guard: avoid setState after unmount for async handlers.
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const prevAvatarUrlRef = useRef(profile?.avatarUrl);
  useEffect(() => {
    if (profile && !isEditingRef.current) {
      setFirstName(profile.firstName ?? "");
      setLastName(profile.lastName ?? "");
      setTimezone(profile.timezone ?? "");
    }
    // Only reset image error when the avatar URL actually changes
    if (profile?.avatarUrl !== prevAvatarUrlRef.current) {
      prevAvatarUrlRef.current = profile?.avatarUrl;
      setAvatarLoadError(false);
    }
    // Narrow deps to specific fields (not the whole profile object) so
    // unrelated refetches don't re-run this effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.firstName, profile?.lastName, profile?.timezone, profile?.avatarUrl]);

  const savingRef = useRef(false);
  const handleSave = useCallback(async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setFormError(null);
    setSaved(false);
    const trimmedFirst = firstName.trim();
    const trimmedLast = lastName.trim();
    const trimmedTz = timezone.trim();
    try {
      await updateProfile.mutateAsync({
        firstName: trimmedFirst || null,
        lastName: trimmedLast || null,
        timezone: trimmedTz || null,
      });
      if (!isMountedRef.current) return;
      // Reflect trimmed values locally so the UI matches what was persisted.
      setFirstName(trimmedFirst);
      setLastName(trimmedLast);
      setTimezone(trimmedTz);
      isEditingRef.current = false;
      trackEvent("profile_updated");
      setSaved(true);
    } catch (err) {
      if (!isMountedRef.current) return;
      reportError(err, { scope: "account-save" });
      setFormError("Could not save your changes. Please try again.");
    } finally {
      if (isMountedRef.current) savingRef.current = false;
    }
  }, [firstName, lastName, timezone, updateProfile]);

  const handleAvatarUpload = useCallback(async () => {
    const userId = session?.user?.id;
    const accessToken = session?.access_token;
    if (!userId || !accessToken) {
      setFormError("You must be signed in to change your photo.");
      return;
    }
    setFormError(null);
    setAvatarPending(true);
    try {
      const result = await pickAndUploadAvatar(userId, accessToken);
      if (!isMountedRef.current) return;
      if (!result.ok) {
        if (!result.cancelled) setFormError(result.error);
        return;
      }
      // S5: wrap profile save separately so an upload success + save failure
      // surfaces a clear, actionable error instead of a generic catch message.
      try {
        await updateProfile.mutateAsync({ avatarUrl: result.url });
        if (!isMountedRef.current) return;
        trackEvent("avatar_updated");
        setAvatarLoadError(false);
        setAvatarVersion((v) => v + 1);
      } catch (saveErr) {
        if (!isMountedRef.current) return;
        setFormError("Image uploaded but could not save profile. Please try again.");
        reportError(saveErr, { scope: "account-avatar-save" });
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      reportError(err, { scope: "account-avatar" });
      setFormError("Could not update your photo. Please try again.");
    } finally {
      if (isMountedRef.current) setAvatarPending(false);
    }
  }, [session, updateProfile]);

  const isSaving = updateProfile.isPending;

  if (isLoading) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator accessibilityLabel="Loading profile" />
        </View>
      </SafeAreaView>
    );
  }

  if (profileError) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
        <View className="flex-1 items-center justify-center gap-4 px-6">
          <Text className="text-destructive">Could not load your profile.</Text>
          <Button variant="outline" size="lg" onPress={() => refetch()} accessibilityLabel="Retry loading profile">
            <Text>Retry</Text>
          </Button>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1"
      >
        <ScrollView
          contentContainerClassName="grow px-6 py-8"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <View className="flex flex-col gap-6">
            <View className="flex flex-col gap-2">
              <Text className="text-2xl font-bold text-foreground">Account</Text>
              <Text className="text-muted-foreground">{session?.user?.email ?? ""}</Text>
            </View>

            <View className="flex flex-col items-center gap-3">
              <View
                className="h-24 w-24 overflow-hidden rounded-full bg-muted"
                accessibilityRole="image"
                accessibilityLabel="Profile photo"
              >
                {avatarUrl && !avatarLoadError ? (
                  <Image
                    key={avatarVersion}
                    source={{ uri: avatarUrl }}
                    className="h-24 w-24"
                    contentFit="cover"
                    cachePolicy="none"
                    onError={() => setAvatarLoadError(true)}
                    accessible={false}
                  />
                ) : (
                  <View className="h-full w-full items-center justify-center">
                    <Text className="text-xl text-muted-foreground">
                      {(
                        firstGlyph(profile?.firstName) +
                          firstGlyph(profile?.lastName) ||
                        firstGlyph(session?.user?.email) ||
                        "?"
                      ).toUpperCase()}
                    </Text>
                  </View>
                )}
              </View>
              <Button variant="outline" size="lg" onPress={handleAvatarUpload} disabled={avatarPending || isSaving} accessibilityLabel="Change profile photo">
                {avatarPending ? <ActivityIndicator accessibilityLabel="Uploading photo" /> : <Text>Change photo</Text>}
              </Button>
            </View>

            <View className="flex flex-col gap-4">
              <FormField label="First name">
                <FormInput
                  value={firstName}
                  onChangeText={setFirstName}
                  onFocus={() => { isEditingRef.current = true; }}
                  onBlur={() => { isEditingRef.current = false; }}
                  placeholder="Ada"
                  autoCapitalize="words"
                  editable={!isSaving}
                />
              </FormField>

              <FormField label="Last name">
                <FormInput
                  value={lastName}
                  onChangeText={setLastName}
                  onFocus={() => { isEditingRef.current = true; }}
                  onBlur={() => { isEditingRef.current = false; }}
                  placeholder="Lovelace"
                  autoCapitalize="words"
                  editable={!isSaving}
                />
              </FormField>

              <FormField label="Timezone">
                <FormInput
                  value={timezone}
                  onChangeText={setTimezone}
                  onFocus={() => { isEditingRef.current = true; }}
                  onBlur={() => { isEditingRef.current = false; }}
                  placeholder="America/New_York"
                  autoCapitalize="none"
                  editable={!isSaving}
                />
              </FormField>

              <FormError message={formError} />
              {saved ? (
                <Text
                  className="text-sm text-muted-foreground"
                  accessibilityLiveRegion="polite"
                >
                  Saved.
                </Text>
              ) : null}

              <Button onPress={handleSave} disabled={isSaving || avatarPending} accessibilityLabel="Save profile changes">
                {isSaving ? (
                  <ActivityIndicator className="text-primary-foreground" accessibilityLabel="Saving" />
                ) : (
                  <Text className="text-primary-foreground">Save changes</Text>
                )}
              </Button>
            </View>

            {profile?.appRole === "admin" && (
              <View className="flex flex-col gap-2">
                <Text className="text-sm font-medium text-muted-foreground">Admin</Text>
                <Pressable
                  onPress={() => router.push("/(app)/admin/dashboard")}
                  className="min-h-11 flex flex-row items-center gap-3 rounded-xl bg-card p-4 active:opacity-70"
                  accessibilityRole="button"
                  accessibilityLabel="Admin dashboard"
                >
                  <LayoutDashboard size={18} className="text-muted-foreground" />
                  <Text className="flex-1 font-medium text-card-foreground">Dashboard</Text>
                </Pressable>
                <Pressable
                  onPress={() => router.push("/(app)/admin/users")}
                  className="min-h-11 flex flex-row items-center gap-3 rounded-xl bg-card p-4 active:opacity-70"
                  accessibilityRole="button"
                  accessibilityLabel="Manage users"
                >
                  <Shield size={18} className="text-muted-foreground" />
                  <Text className="flex-1 font-medium text-card-foreground">Manage users</Text>
                </Pressable>
                <Pressable
                  onPress={() => router.push("/(app)/admin/audit-logs")}
                  className="min-h-11 flex flex-row items-center gap-3 rounded-xl bg-card p-4 active:opacity-70"
                  accessibilityRole="button"
                  accessibilityLabel="Audit logs"
                >
                  <ScrollText size={18} className="text-muted-foreground" />
                  <Text className="flex-1 font-medium text-card-foreground">Audit logs</Text>
                </Pressable>
                <Pressable
                  onPress={() => router.push("/(app)/admin/settings")}
                  className="min-h-11 flex flex-row items-center gap-3 rounded-xl bg-card p-4 active:opacity-70"
                  accessibilityRole="button"
                  accessibilityLabel="App settings"
                >
                  <Settings size={18} className="text-muted-foreground" />
                  <Text className="flex-1 font-medium text-card-foreground">App settings</Text>
                </Pressable>
              </View>
            )}

            <Button variant="destructive" onPress={handleSignOutPress} accessibilityLabel="Sign out">
              <Text className="text-destructive-foreground">Sign out</Text>
            </Button>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
