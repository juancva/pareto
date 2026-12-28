# Lint runs on Oxlint, with JS plugins that are still alpha

Oxlint replaces ESLint because it checks the whole repo, types included, in about a second instead of about fourteen. The rules it lacks run as JS plugins (`no-restricted-syntax` from `oxlint-plugin-eslint`, and the local rules in `scripts/oxlint/`), which Oxc marks as alpha and outside semver, so `oxlint` and `oxlint-plugin-eslint` are pinned to 1.99.0 and `oxlint-tsgolint` to 7.1.2000. We accept that because the tests in `apps/web/tests/unit/lint/` plant the mistakes those plugins catch and fail if an upgrade stops catching them.
