# AGENTS.md

The website of Agio, agioah.com: an Astro site (static output) served by Cloudflare (`wrangler.jsonc`, the `dist/` folder).

## Layout

- `src/pages/`: one file per address (`index`, `listas`, `subasta`, `skins`, `report`, `404`) and `sitemap.xml.ts`.
- `src/layouts/`, `src/components/`: the shared head, header, footer and the page script component.
- `src/styles/`: the stylesheets, split by area (`site/` keeps the order of the rules).
- `src/scripts/`: TypeScript modules by job: `lib/` (i18n, money, store, dom, icons), `data/` (price files), `auction/`,
  `lists/` (buy lists: codec, store, page, panel), `skins/` (colour format, picker, page), `home/` (examples and reel),
  `app/` (router, drawer, events, entry), `report/` (error report page).
- `src/data/`: sample data of the examples and the icon sheet plan (`icon-sheets.json`, `sample-icons.json`).
- `public/`: static sources only: `_headers`, favicon, `og.png`, `robots.txt`, `licenses/`. The price files `public/data/`
  and the icon sheets `public/icons/` are generated and git-ignored.
- `scripts/`: the data and check scripts (`data.mjs`, `catalogue.mjs`, `sheets.mjs`, `icons.mjs`, `sample-icons.mjs`,
  `check-csp.mjs`).

## Commands

```sh
mise install          # node, pnpm, gitleaks
mise run install      # locked dependencies
mise run dev          # local preview (Astro dev server)
mise run build        # static site into dist/
mise run check        # types, unit tests, sample icons, build, strict policy, wrangler dry run, secret scan
mise run deploy       # publish agioah.com: only with the owner's approval (builds first, needs prices and icons)
```

## Rules

- Everything is in English: code, docs, commits (Conventional Commits). The page is in Spanish (neutral, no voseo) and
  English: every text carries both, and the texts of the page are kept as they are.
- This repository will be public. No key, token, server address, account id, e-mail or personal path, not even in the
  history. The server code of Agio Vault never comes here.
- The page loads only its own files. No inline `<script>` or `<style>`, no `style` attribute, no inline event handler and no
  `eval`: `public/_headers` sets a strict policy and `mise run check:csp` checks the build.
- The stylesheets and scripts are external files of the site, named by hash, cached for a year (`/assets/`).
- Only the owner validates design.
