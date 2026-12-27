# Web-only template in a monorepo

The template shipped a web app and an Expo app. The owner asked to keep only what is needed, and the one project that uses the mobile code has its own copy, so the template now ships only `apps/web` and the shared packages; the mobile code is in the git tag `archive/mobile-expo`. The monorepo was built to share code between the two apps and was kept when mobile left; the reason for keeping it was not recorded.

The packages use the neutral scope `@repo`, so a fork does not carry the template's brand and has nothing to rename.
