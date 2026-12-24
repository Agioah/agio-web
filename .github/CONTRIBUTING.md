# Contributing

Thank you for helping. This is the website of Agio, agioah.com: an Astro site, served by Cloudflare.
The folders are explained in `docs/README.md`.

## How to run it

```sh
mise install        # the tools of mise.toml (node, pnpm, gitleaks, lefthook)
mise run install    # the locked dependencies and the git hooks
mise run dev        # preview at a local address
mise run check      # every check, the same as CI
```

Run `mise activate` in your shell, or the git hooks cannot find `lefthook` and `mise`.

## What is accepted

- Fixes for bugs and for wrong texts, in Spanish and in English. Every visible text has both versions.
- Documentation and tests.
- Ideas, through the issue form. Discuss a larger change in an issue before you write it.

Only the owner validates design. A change to how the site looks or behaves is not merged without the owner's approval,
and an issue or a pull request that asks for it is kept open for the owner.

## Rules

- Open a pull request against `main`, in a branch of its own, one change per pull request.
- Commits and pull requests in English, following Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, ...). The
  commit-msg hook checks the message.
- The pre-commit hook scans the staged files for secrets and formats the files that prettier covers.
- Never add a key, a token, an e-mail, a server address, an account id, a personal path, the price files
  (`public/data/`) or the icon files (`public/icons/`). They are not in git on purpose: see `docs/deploy.md`.
- Do not skip the hooks (`--no-verify`). Fix what they report.

## Reporting

Bugs and wrong prices: the issue forms, or the report page of the site. Security problems: see `SECURITY.md`.
