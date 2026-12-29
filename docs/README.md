<p align="center">
  <a href="https://agioah.com"><img src="assets/banner.png" alt="Agio: all your gold, in one addon for World of Warcraft: Forever"></a>
</p>

<h1 align="center">Agio website</h1>

<p align="center">
  <a href="https://github.com/Agioah/agio-web/actions/workflows/ci.yml"><img src="https://github.com/Agioah/agio-web/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/Agioah/agio-web/actions/workflows/codeql.yml"><img src="https://github.com/Agioah/agio-web/actions/workflows/codeql.yml/badge.svg" alt="CodeQL"></a>
  <a href="../LICENSE"><img src="https://img.shields.io/badge/license-MIT-dca77f" alt="MIT license"></a>
</p>

The website of [Agio](https://agioah.com), an Auction House and accounting addon for World of Warcraft: Forever. It
shows public price data for the items of the game, lists to copy into the addon, the auction page and the skins of
the addon. The page is in ten languages: English, Spanish and eight translations (German, French, Italian, Portuguese,
Russian, Korean, Simplified and Traditional Chinese).

The site is made with [Astro](https://astro.build). It builds static files into `dist/`, which Cloudflare serves.

This repository is part of [Agio on GitHub](https://github.com/Agioah), the organization that holds the projects of Agio.
Only its owner approves and publishes changes.

Agio is not affiliated with or endorsed by Blizzard Entertainment. World of Warcraft and Blizzard are trademarks of
Blizzard Entertainment, Inc.

## Run it

You need [mise](https://mise.jdx.dev). It installs the tools of `mise.toml` (node, pnpm, gitleaks, lefthook).

```sh
mise install          # the tools
mise run install      # the locked dependencies and the git hooks
mise run dev          # a local preview
mise run build        # builds the site into dist/
mise run check        # every check that CI runs
```

## Where things are

| Folder                            | What it holds                                                                                                           |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `src/pages/`                      | One file per address: English at the root, Spanish under `es/`, the others under `[lang]/`.                             |
| `src/layouts/`, `src/components/` | The page frames, the header and the footer.                                                                             |
| `src/scripts/`                    | The code that runs in the browser, one folder per area.                                                                 |
| `src/styles/`                     | The stylesheets: `shared/` for the whole site, `pages/` for one page.                                                   |
| `src/texts/`                      | The translations of the eight languages written from English, one JSON per language.                                    |
| `src/data/`, `src/config/`        | Sample data and the settings of the site (addresses, menu, languages, titles).                                          |
| `public/`                         | Files served as they are: icon, headers, `robots.txt`.                                                                  |
| `scripts/`                        | Tools that run on a computer: item catalogue, prices, icon sheets, translations and checks.                             |
| `docs/`                           | This page, the deploy notes, the issue triage design, the trademarks, and the changelog page with how to publish to it. |

Commands and rules for coding agents and contributors are in [AGENTS.md](../AGENTS.md). How to contribute is in
[CONTRIBUTING.md](../.github/CONTRIBUTING.md). Deploy notes are in [deploy.md](deploy.md).

## What is not in this repository, and why

- **The price data** (`public/data/`). It is generated from the prices that the Agio server collects. It changes all the
  time, so it is generated at build time and never committed.
- **The icon sheets** (`public/icons/`). The item images come from the game. They are downloaded by `mise run sheets`
  when a build needs them, not kept in git.
- **The server.** The API and the data pipeline of Agio are in a separate, private project.
- **Keys, tokens and account data.** Cloudflare and GitHub secrets are kept in their dashboards. Local settings live in
  untracked files (`.env`, `.dev.vars`, `scripts/local.json`), which are listed in `.gitignore`.

`mise run check` works without the price data and the icon sheets, so CI runs on a clean clone.

## Report a problem

Wrong prices, missing items or a bug in the site: use the [report page](https://agioah.com/report) or open an issue
with the forms in this repository. Security problems: see [SECURITY.md](../.github/SECURITY.md).

## License

The code is open source under the [MIT license](../LICENSE). The name "Agio", its logo and its pictures are not part of it:
see [trademarks.md](trademarks.md).
