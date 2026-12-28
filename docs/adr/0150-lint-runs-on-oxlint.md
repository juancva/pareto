# Lint runs on Oxlint, with JS plugins that are still alpha

Oxlint replaces ESLint: it checks the whole repo in about a second instead of about fourteen, types included. The rules that Oxlint lacks run as JS plugins: `no-restricted-syntax` from `oxlint-plugin-eslint` (colors, channels, dates and casts in Edge Functions) and the local rules in `scripts/oxlint/`.

Oxc marks JS plugins as alpha and outside semver, so `oxlint` and `oxlint-plugin-eslint` are pinned to 1.99.0 and `oxlint-tsgolint` to 7.1.2000. We accept that because the tests in `apps/web/tests/unit/lint/` plant each mistake and fail if an upgrade stops catching it.
