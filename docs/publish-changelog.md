# How to publish a changelog version

The changelog page is at [agioah.com/changelog](https://agioah.com/changelog). Its content is read from a branch of the
public addon repository, so **publishing a version needs no deploy of the site**: you push to the branch, and the page shows
the new content within about five minutes.

## Where the content lives

The branch is `changelog` of [`Agioah/agio-addon`](https://github.com/Agioah/agio-addon). Its files sit at the root of the
branch:

| File               | What it holds                                                                                                                                                                                              |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CHANGELOG.md`     | The text of every version, one `## <version>` section each, newest first.                                                                                                                                  |
| `releases.json`    | The release date of each version: `{ "0.18.2": "2026-12-27" }`.                                                                                                                                            |
| `coming-up.json`   | Optional planned items listed first in the version index as "Upcoming" and shown in an open "Coming up in <version>" box when selected (`#upcoming-<version>`), tagged "Upcoming" and "Subject to change". |
| `<version>.json`   | The cards of one version (what changed on screen). Optional: a version without it shows its text only.                                                                                                     |
| `<version>/*.webp` | The pictures that the cards of that version name. They are served by the Worker, not by the site.                                                                                                          |

The site never stores these pictures or this text. The Worker reads them from the branch with no token, and serves them
from its cache.

## Publish a version

1. **The text.** Add the section of the version to `CHANGELOG.md` on the branch. Do not put unreleased work in it: what is
   in the file is what the page shows.
2. **The date.** Add the version to `releases.json` with its release date as `YYYY-MM-DD`. The date must be a real calendar
   date.
3. **The cards (optional).** Add `<version>.json`. The shape is:

   ```json
   {
     "version": "0.18.2",
     "previous": "0.18.1",
     "changes": [
       {
         "id": "auction-columns",
         "title": "Columns of the offer list",
         "area": "Auction house",
         "text": "One control sets the alignment of every column at once.",
         "status": "changed",
         "before": {
           "src": "auction-columns-before.webp",
           "width": 1600,
           "height": 883
         },
         "after": {
           "src": "auction-columns-after.webp",
           "width": 1600,
           "height": 883
         },
         "focus": { "x": 0.05, "y": 0.15, "w": 0.4, "h": 0.6 }
       }
     ]
   }
   ```

   - `version` must be the file's version (`0.18.2`), and `previous` is the version the "before" pictures come from, or
     `null` for the first version.
   - `changes` lists the cards, newest first. Each card has an `id` (lower-case words joined by hyphens, unique in the
     version), a `title`, an `area` (a short name of the part of the addon), a `text`, and a `status`.
   - `status` is `changed` (a `before` and an `after` picture, shown with a divider the visitor moves) or `new` (an
     `after` picture only, shown with a "New" mark, and no `before`).
   - `before` and `after` are `{ "src", "width", "height" }`. `src` is a file name inside `<version>/`: lower-case letters,
     digits and hyphens, then `.webp`, with no folder. `width` and `height` are the picture's size in pixels.
   - `focus` is optional: the part of the picture the change is about, as fractions of its size (`x`, `y`, `w`, `h`, from 0
     to 1), drawn as a frame. It must stay inside the picture.
   - `"hidden": true` keeps a card in the file without showing it. A hidden card may have no pictures.
   - `rev` is optional and explained below.

4. **The pictures.** Add the WebP files the cards name to `<version>/` on the branch. Each file is at most 2 MB.

Within about five minutes the page shows the version. No deploy is needed.

## Limits

The Worker checks every file before it shows it. These are the limits:

- `CHANGELOG.md`: 300 KB; 60 versions; 40 sections per version; 300 items per list; 2000 characters per line.
- `releases.json`: 500 entries.
- `coming-up.json`: `schema: 1`; at most 12 items; `version` made of digits and dots (up to 40 characters); `area` up to 40
  characters; `text` up to 160 characters. No release date is shown.
- `<version>.json`: 80 cards per version; `id` up to 60 characters; `title` up to 160; `area` up to 60; `text` up to 1000;
  `rev` up to 32 characters.
- A picture: WebP, at most 2 MB, at most 10000 pixels per side.

Only versions made of three numbers (`0.18.2`) can have pictures. A beta such as `0.18.0-beta1` shows its text only.

## What happens when something is wrong

The page never shows an error and never goes empty. The Worker keeps the last good copy of each part:

- A text or a date file that fails its checks, or cannot be read, keeps the last good copy. A date file with some valid entries
  keeps the valid ones.
- A `coming-up.json` file that is missing, cannot be read, or fails any check (even a single bad item) hides the
  "Coming up" box(es) and index entries and leaves the rest of the page unchanged.
- A card file that fails its checks drops only the pictures of that version. The text and the other versions are unchanged.
- A picture that cannot be read hides its own card on the page. A picture that is not WebP is refused.
- Before the first copy of the branch is read, the page shows the snapshot built into the site (see below).

So a mistake does not break the page, but it does stop your change from showing. Check the file in the branch against the
limits above.

## Correct a version

- **Text, date, card title or sentence:** edit the file on the branch. It shows within about five minutes.
- **A picture that changed under the same name:** set a new `rev` in `<version>.json`, for example `"rev": "r2"`, and push.
  The page then names the picture under a new address, so no browser or cache keeps the old one; the new picture shows
  within about five minutes, with the rest of the version. Without a `rev`, a picture is cached for five minutes only, so
  it also shows within about five minutes.
- **A version that must not show:** delete its `<version>.json` (its pictures stop) or remove its section from
  `CHANGELOG.md` (its text stops).

## The snapshot in the site

The site keeps a copy of the content in `src/data/changelog/` (`CHANGELOG.md`, `releases.json`, `coming-up.json`, `<version>.json`). It is the
build's fallback, shown when the branch cannot be read before the first copy is stored. It is not the source of the page.
To refresh the snapshot from the branch, run this in the repository (PowerShell):

```powershell
mise run changelog
```

The task writes the three text and JSON files into `src/data/changelog/`. The pictures are not copied: they are not in the
repository. Review the diff and commit it only when you want the build to carry the new content. `mise run build` fails
when the snapshot breaks the checks, so a bad snapshot never reaches the site.

## Where the code is

- `src/worker/changelog.ts`: reads the branch, keeps the copy in the cache, and proxies the pictures.
- `src/config/changelog.ts`: the repository, the branch and the limits.
- `src/scripts/changelog/`: the checks and the page's rendering, shared by the build and the Worker.
- `scripts/changelog/fetch.mjs`: refreshes the snapshot (`mise run changelog`).
