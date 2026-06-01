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
 *
 * Staged avatar model (ADR-0120): tapping "Change photo" stages the image
 * locally. The upload + DB write happen atomically when the user taps
 * "Save changes". This mirrors the web AvatarUploader behaviour.
 */
import { useProfile, useUpdateProfile } from "@pareto/hooks";
import { uploadAvatar } from "@pareto/storage";
import { firstGlyph } from "@pareto/utils";
import { useRouter } from "expo-router";
import { LayoutDashboard, ScrollText, Settings, Shield } from "lucide-react-native";
import { Image } from "expo-image";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AdminLinkRow } from "@/components/admin/admin-link-row";
import { FormError } from "@/components/forms/form-error";
import { FormField } from "@/components/forms/form-field";
import { FormInput } from "@/components/forms/form-input";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useAuth } from "@/lib/auth-context";
import { reportError, trackEvent } from "@/lib/observability";
import { pickAvatar, type AvatarStagedAsset } from "@/lib/storage/avatar.native";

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
  // avatarPending: true only during the picker dialog (fast, <1s).
  const [avatarPending, setAvatarPending] = useState(false);
  // Staged asset: set after the user picks a photo, cleared after successful Save.
  const [stagedAvatarAsset, setStagedAvatarAsset] = useState<AvatarStagedAsset | null>(null);
  // Error surfaced specifically near the "Change photo" button.
  const [avatarPickError, setAvatarPickError] = useState<string | null>(null);
  // S6: bumped after each successful avatar save to force expo-image to
  // re-fetch from CDN even though the stable URL hasn't changed.
  const [avatarVersion, setAvatarVersion] = useState(0);
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const avatarUrl = profile?.avatarUrl ?? null;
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

  // isSavingProfile: true for the full save sequence (avatar upload + DB write).
  // updateProfile.isPending only covers the DB write phase; during the avatar
  // upload phase isPending is false, leaving the Save button enabled and allowing
  // a concurrent second tap. isSavingProfile closes that window.
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const savingRef = useRef(false);
  const handleSave = useCallback(async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setIsSavingProfile(true);
    setFormError(null);
    setSaved(false);

    try {
      // Step 1: upload staged avatar bytes BEFORE the profile mutation so both
      // changes land in a single updateProfile call.
      let uploadedAvatarPath: string | undefined;
      if (stagedAvatarAsset) {
        const userId = session?.user?.id;
        if (!userId) {
          setFormError("You must be signed in to change your photo.");
          return;
        }
        try {
          uploadedAvatarPath = await uploadAvatar(stagedAvatarAsset.fileForUpload, userId);
        } catch (uploadErr) {
          if (!isMountedRef.current) return;
          reportError(uploadErr, { scope: "account-avatar-upload" });
          setFormError("Could not upload your photo. Please try again.");
          return;
        }
      }

      // Step 2: single mutation with all changes (text fields + optional avatar).
      const trimmedFirst = firstName.trim();
      const trimmedLast = lastName.trim();
      const trimmedTz = timezone.trim();
      await updateProfile.mutateAsync({
        firstName: trimmedFirst || null,
        lastName: trimmedLast || null,
        timezone: trimmedTz || null,
        ...(uploadedAvatarPath !== undefined ? { avatarUrl: uploadedAvatarPath } : {}),
      });
      if (!isMountedRef.current) return;
      // Reflect trimmed values locally so the UI matches what was persisted.
      setFirstName(trimmedFirst);
      setLastName(trimmedLast);
      setTimezone(trimmedTz);
      setStagedAvatarAsset(null); // clear staged state after successful save
      isEditingRef.current = false;
      trackEvent("profile_updated");
      if (uploadedAvatarPath) {
        trackEvent("avatar_updated");
        setAvatarLoadError(false);
        setAvatarVersion((v) => v + 1);
      }
      setSaved(true);
    } catch (err) {
      if (!isMountedRef.current) return;
      reportError(err, { scope: "account-save" });
      setFormError("Could not save your changes. Please try again.");
    } finally {
      if (isMountedRef.current) {
        savingRef.current = false;
        setIsSavingProfile(false);
      }
    }
  }, [firstName, lastName, timezone, stagedAvatarAsset, session, updateProfile]);

  /**
   * Pick only — no upload. The picked asset is staged locally so the user can
   * see the preview and still cancel by not tapping Save.
   */
  const handleAvatarPick = useCallback(async () => {
    const userId = session?.user?.id;
    if (!userId) {
      setFormError("You must be signed in to change your photo.");
      return;
    }
    setAvatarPickError(null);
    setAvatarPending(true);
    try {
      const result = await pickAvatar();
      if (!isMountedRef.current) return;
      if (!result.ok) {
        if (!result.cancelled) setAvatarPickError(result.error);
        return;
      }
      setStagedAvatarAsset(result.asset);
    } finally {
      if (isMountedRef.current) setAvatarPending(false);
    }
  }, [session]);

  // Preview: show the staged local URI while the user hasn't saved yet;
  // fall back to the server URL after save (or on fresh load).
  const avatarPreviewUri = stagedAvatarAsset?.localUri ?? avatarUrl;

  // Dynamic accessibility label for the photo button: reflects staged state so
  // screen readers announce what tapping will do rather than static copy.
  const photoButtonLabel = stagedAvatarAsset
    ? "Photo selected, tap Save changes to apply"
    : "Change profile photo";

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
                {avatarPreviewUri && !avatarLoadError ? (
                  <Image
                    key={avatarVersion}
                    source={{ uri: avatarPreviewUri }}
                    className="h-24 w-24"
                    contentFit="cover"
                    // `key={avatarVersion}` already forces a fresh mount on save, so
                    // memory-disk caching is safe and avoids a network round-trip on
                    // every re-render after the upload completes.
                    cachePolicy={stagedAvatarAsset ? "memory" : "memory-disk"}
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
              <Button
                variant="outline"
                size="lg"
                onPress={handleAvatarPick}
                disabled={avatarPending || isSavingProfile}
                accessibilityLabel={photoButtonLabel}
              >
                {avatarPending ? (
                  <ActivityIndicator accessibilityLabel="Selecting photo" />
                ) : (
                  <Text>{stagedAvatarAsset ? "Photo selected" : "Change photo"}</Text>
                )}
              </Button>
              {avatarPickError ? <FormError message={avatarPickError} /> : null}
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
                  editable={!isSavingProfile}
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
                  editable={!isSavingProfile}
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
                  editable={!isSavingProfile}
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

              <Button onPress={handleSave} disabled={isSavingProfile} accessibilityLabel="Save profile changes">
                {isSavingProfile ? (
                  <ActivityIndicator className="text-primary-foreground" accessibilityLabel="Saving" />
                ) : (
                  <Text className="text-primary-foreground">Save changes</Text>
                )}
              </Button>
            </View>

            {profile?.appRole === "admin" && (
              <View className="flex flex-col gap-2">
                <Text className="text-sm font-medium text-muted-foreground">Admin</Text>
                <AdminLinkRow
                  icon={LayoutDashboard}
                  label="Dashboard"
                  accessibilityLabel="Admin dashboard"
                  onPress={() => router.push("/(app)/admin/dashboard")}
                />
                <AdminLinkRow
                  icon={Shield}
                  label="Manage users"
                  accessibilityLabel="Manage users"
                  onPress={() => router.push("/(app)/admin/users")}
                />
                <AdminLinkRow
                  icon={ScrollText}
                  label="Audit logs"
                  accessibilityLabel="Audit logs"
                  onPress={() => router.push("/(app)/admin/audit-logs")}
                />
                <AdminLinkRow
                  icon={Settings}
                  label="App settings"
                  accessibilityLabel="App settings"
                  onPress={() => router.push("/(app)/admin/settings")}
                />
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
