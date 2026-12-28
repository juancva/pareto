# CI runs on GitHub's own runners, with CodeQL and zizmor

Web CI takes about four minutes, most of them starting Supabase and driving the browser, so we stay on GitHub's runners, which are free and have 4 vCPUs on a public repo. Blacksmith does not accept repos of a personal account; a private project in an organization can switch to it, or to any other runner, by setting the repository variable `CI_RUNNER`.

CodeQL finds vulnerabilities in the code, `pnpm audit` in the dependencies, zizmor in the workflows, and GitHub blocks a pushed secret. We do not add SonarQube, because Oxlint, knip and CodeQL already cover size, complexity, dead code and security, nor Black Duck, which serves companies that must report the license of every component. Actions are pinned to a commit, because whoever controls a tag can move it to other code.
