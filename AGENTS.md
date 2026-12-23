# AGENTS.md

The website of Agio, agioah.com: static files in `public/`, served by Cloudflare (`wrangler.jsonc`).

## Commands

```sh
mise install          # node, pnpm, gitleaks
mise run install      # locked dependencies
mise run dev          # local preview
mise run check        # inline hashes, wrangler dry run, secret scan
mise run deploy       # publish agioah.com: only with the owner's approval
```

## Rules

- Everything is in English: code, docs, commits (Conventional Commits). The page is in Spanish (neutral, no voseo) and
  English: every text carries both.
- This repository will be public. No key, token, server address, account id, e-mail or personal path, not even in the
  history. The server code of Agio Vault never comes here.
- The page loads only its own files. Its inline `<script>` and `<style>` are allowed by hash in `public/_headers`:
  `mise run check` fails when a block changes and its hash does not.
- Only the owner validates design.
