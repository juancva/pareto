# Packages

Each package of code is a deep module: a lot of behaviour behind few entry points. Only the files at its root are public. Everything in a folder is private, so it can change without a search for callers.

```text
packages/<name>/
  package.json    exports: one line for each entry point
  index.ts        an entry point: import it from outside as @repo/<name>
  errors.ts       another one: @repo/<name>/errors
  lib/            the implementation, hidden from outside
  tests/          tests and their fixtures
```

Copy `packages/example`, which nothing uses, to start a package, or delete it.

`pnpm depcruise:check` rejects an import that breaks this, and names the rule. The files of one package import each other as they like.

## Several small entry points, not a barrel

Give a separate use its own root file and its line in `exports`, as `@repo/db/errors`. Do not send a whole folder out through one `index.ts` with `export *`: whoever imports one function loads the rest, and nothing says what is public on purpose. `hooks`, `utils` and `validators` still do it: do not copy them.

A package never contains another package.
