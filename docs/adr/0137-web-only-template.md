# ADR-0137: Web-only template

Accepted, 2026-12-21.

## Context

The template shipped a web app and an Expo app. The owner asked to keep only what is needed, and the one project
that uses the mobile code has its own copy.

## Decision

The template ships only `apps/web` and the shared packages. The mobile app, its packages, workflows, skills and
rules are removed. The monorepo stays.

## Consequences

- A project that needs mobile recovers the app from the git tag `archive/mobile-expo` and updates it.
