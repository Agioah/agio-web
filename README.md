# Agio website

The website of [Agio](https://agioah.com), an Auction House and accounting addon for World of Warcraft: Forever. It
shows public price data for the items of the game, lists to copy into the addon, the auction page and the skins of
the addon. The page is in Spanish and English.

The site is static files in `public/`, built from `prototype/` by `scripts/build.mjs`, and served by Cloudflare.

Agio is not affiliated with or endorsed by Blizzard Entertainment. World of Warcraft and Blizzard are trademarks of
Blizzard Entertainment, Inc.

## Run it

You need [mise](https://mise.jdx.dev). It installs the tools of `mise.toml` (node, pnpm, gitleaks, lefthook).

```sh
mise install          # the tools
mise run install      # the locked dependencies and the git hooks
mise run dev          # a local preview, with Wrangler
mise run build        # builds the pages into public/
mise run check        # every check that CI runs
```

Commands and rules for coding agents and contributors are in [AGENTS.md](AGENTS.md). How to contribute is in
[CONTRIBUTING.md](CONTRIBUTING.md). Deploy notes are in [docs/deploy.md](docs/deploy.md).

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
with the forms in this repository. Security problems: see [SECURITY.md](SECURITY.md).

## License

The code is open source under the [MIT license](LICENSE). The name "Agio", its logo and its pictures are not part of it:
see [TRADEMARKS.md](TRADEMARKS.md).
