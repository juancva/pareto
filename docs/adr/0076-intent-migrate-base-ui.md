# ADR-0076: Move from Radix to Base UI, step by step

Accepted, 2026-04-13.

## Context

shadcn/ui supports Base UI and Radix with the same import paths. Base UI is one package, lighter, and actively
maintained.

## Decision

The template will move to Base UI one component at a time. A new unstyled primitive uses
`@base-ui/react`. Existing Radix components stay until they are migrated.

## Consequences

- The migration has not started: `apps/web/components.json` still uses the `radix-vega` style. Do not change
  that preset on its own, because the generated imports would stop matching.
- Never mix both libraries inside one component.
