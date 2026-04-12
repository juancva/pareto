# Blueprint Feature Registry

Installable feature modules for Blueprint forks. Each feature is a self-contained set of files (components, routes, migrations, hooks) that extends the base template.

## Philosophy

Blueprint's base template includes only what 80%+ of apps need. Everything else is a feature module you install when your fork needs it. Inspired by shadcn/ui (component registry), Supabase UI (block registry), and Canvas by Airdev (feature toggles).

See [ADR-0027](../docs/decisions/0027-minimal-base-installable-features.md) for the full decision.

## Available features

| Feature                       | Status | Install method                    |
| ----------------------------- | ------ | --------------------------------- |
| [Social Auth](./social-auth/) | Manual | Supabase UI block or manual steps |

## How it works today

Each feature has a `README.md` with manual installation steps. The `registry.json` file describes all features and their files for future CLI automation.

## Future: CLI automation

The goal is a CLI tool that automates installation:

```bash
npx blueprint add social-auth
```

This would: copy files, modify existing files (add imports, update routes), run migrations, and update env templates. This is tracked in the roadmap as "Feature Registry CLI".

## Contributing a feature module

1. Create a directory under `features/` with your feature name
2. Add a `README.md` with manual installation steps
3. Add an entry to `registry.json` listing all files and modifications
4. Include clear notes on what env vars and Supabase config are needed
