# apps/mobile CLAUDE.md

**Purpose:** the Expo (React Native) mobile surface of the monorepo. Consumes the same `packages/*` (DB/RPC, hooks, validators, types, tokens) as web; UI is mobile-native.

**Stack:** Expo SDK 55 · React Native · Expo Router · NativeWind + react-native-reusables · TypeScript strict. Auth via `onAuthStateChange` + `expo-secure-store` (OAuth PKCE). Env vars use `EXPO_PUBLIC_*`; after editing `apps/web/.env.local` run `pnpm sync-env:mobile` (ADR-0061).

**Where the rules live:**
- HOW (mechanism): the `project-standards` skill, reference file `mobile` (Expo Router, NativeWind/reusables, mobile auth, offline sync, RN review checklist, cross-platform parity) plus `data-fetching`, `supabase-rpc-rls`, `observability-logging`, `testing-tooling`.
- Universal principles: the `standards` skill.
- Behavior + anchors + facts (commands, conventions): root `../../CLAUDE.md`.
- Path-specific edit-time guards: `../../.claude/rules/*` (cross-platform-parity, monorepo-import-guard, etc.).

Cross-platform order (web-first): migration -> typegen -> validator -> hook -> web UI -> mobile UI. `packages/ui` is an intentional stub (ADR-0060): web=shadcn, mobile=reusables, shared SSoT = `packages/config/tailwind/tokens.ts`.

EAS builds and OTA updates: `eas build --platform ios --profile preview`, `eas update --channel preview --message "msg"`.
