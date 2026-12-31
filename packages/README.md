# Packages

Each package is a deep module: a lot of behaviour behind few entry points. Only the files at its root are public. Everything in a folder is private, so it can change without a search for callers.

```text
packages/<name>/
  package.json    exports: one line for each entry point
  index.ts        an entry point: import it from outside as @repo/<name>
  errors.ts       another one: @repo/<name>/errors
  lib/            the implementation, hidden from outside
  tests/          tests and their fixtures
```

Copy `packages/example`, which nothing uses, to start a package, or delete it.

## Rules

`pnpm depcruise:check` runs them, also in CI, on the packages, the app, `scripts/` and the Edge Functions. Each one fails with its name.

- **Only entry points from outside** (`entrypoint-boundary-from-app`, `entrypoint-boundary-across-packages`). The app, a script or another package imports the root files of a package, never a file in its folders. The app and the packages write `@repo/<name>`, never a relative path (`packages-by-name`).
- **Free inside.** The files of one package import each other as they like.
- **Tests use the entry points** (`tests-through-entrypoints`). A test imports root files and its own `tests/` folder, so a change inside `lib/` does not break it.
- **Tests stay private** (`tests-folder-is-private`). Only a test imports from a `tests/` folder.
- **No cycles** (`no-circular`), not even of types only.

## Several small entry points, not a barrel

Give a separate use its own root file and its line in `exports`, as `@repo/db/errors`. Do not send a whole folder out through one `index.ts` with `export *`: whoever imports one function loads the rest, and nothing says what is public on purpose. `hooks`, `utils` and `validators` still do it: do not copy them.

A package never contains another package.
