# `dev` reaches `main` by pull request, and migrations are never consolidated

`feat/*` branches merge into `dev`, and `dev` reaches `main` through a pull request merged as one commit; `main` is then merged back into `dev`. There is no staging branch. The migrations go as they are, and `scripts/create-project.sh` copies them unchanged, so a new project starts with the full list.

Rebuilding them into one baseline gave a shorter list, but a schema dump loses function revokes, policies outside `public`, scheduled jobs and settings rows, and the result was not the SQL that CI had tested.
