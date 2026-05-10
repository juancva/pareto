-- Add theme_preference to profiles for cross-device theme sync.
--
-- Stores the user's UI theme choice (light, dark, system). next-themes still
-- handles instant client-side application via localStorage; this column is the
-- server-of-record so the choice survives logout, follows the user across
-- devices, and hydrates correctly on first login from a new browser.
--
-- Default 'light' aligns with the app's intended initial appearance for new
-- users (system was rejected to avoid surprise dark mode on OS auto-switch).

alter table public.profiles
  add column theme_preference text not null default 'light'
    check (theme_preference in ('light', 'dark', 'system'));

comment on column public.profiles.theme_preference is
  'User UI theme preference. One of: light, dark, system. Default light. Synced from next-themes on change. Read by ThemeSync on login to override localStorage.';
