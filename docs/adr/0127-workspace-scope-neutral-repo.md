# ADR-0127: The package scope is @repo

Accepted, 2026-06-03.

## Context

Packages carried the template's own brand as their scope. Forks inherited the brand, and the script that renamed it
renamed only part.

## Decision

The scope is `@repo/*` in the template and in every fork. The fork script does not rename it.

## Consequences

- Nothing to decide when forking. A step in `.github/workflows/web-ci.yml` rejects the old scope.
