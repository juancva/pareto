# Squash `dev` into `main`; new projects copy the migrations unchanged

`feat/*` branches merge into `dev`, and `dev` reaches `main` only through `scripts/squash-to-main.sh`, which squashes the commits and rebuilds the migrations into one baseline, so a project made from `main` starts with a short history. There is no staging branch.

A schema dump loses function revokes, policies outside `public`, scheduled jobs and settings rows. After a squash they are applied again in a migration and checked with `scripts/verify-post-squash-hardening.sql`, and `scripts/create-project.sh` never dumps: it copies the migrations as they are.
