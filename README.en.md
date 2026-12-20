<p align="center">
  <img src="frontend/public/icon.svg" width="96" alt="">
</p>

<h1 align="center">Trophytracker</h1>

<p align="center"><a href="README.md">Deutsch</a> · <b>English</b></p>

<p align="center">
  Your PlayStation collection in one place: games, trophies, wishlist and prices.<br>
  For PS3, PS4, PS5 and PS Vita, on your phone and in the browser.
</p>

<p align="center">
  <img src="docs/bilder/sammlung-desktop.webp" width="72%" alt="Collection in the browser: covers with platform, trophy progress and status">
  <img src="docs/bilder/sammlung-handy.webp" width="25%" alt="The same collection on a phone">
</p>

Which games are on my shelf, which do I only own digitally, what is still missing for the platinum, and what does a used disc cost right now? Trophytracker answers all of that in one app. Trophies arrive automatically from the PlayStation Network, the camera adds your discs, and prices are updated daily.

The app itself, the guides and the specification are in German.

## What the app does

### Every game in detail

Ownership on disc or as a download, progress, playtime, your own rating and the full trophy list with rarity. Hidden trophies stay covered until you reveal them.

<p align="center">
  <img src="docs/bilder/spieldetail-desktop.webp" width="72%" alt="The Witcher 3 in the browser with trophy list and history">
  <img src="docs/bilder/spieldetail-handy.webp" width="25%" alt="The same game on a phone">
</p>

### Everything at a glance

Trophy level, games per platform, latest platinum, trophies per year and recent activity. Every night the app syncs with the PlayStation Network on its own.

<p align="center">
  <img src="docs/bilder/dashboard-desktop.webp" width="72%" alt="Dashboard in the browser with level, platforms, status and news">
  <img src="docs/bilder/dashboard-handy.webp" width="25%" alt="The same dashboard on a phone">
</p>

### Scan, wish, track prices

<p align="center">
  <img src="docs/bilder/scanner-handy.webp" width="32%" alt="Scanning the barcode of a game case, the app recognises The Witcher 3">
  <img src="docs/bilder/wunschliste-handy.webp" width="32%" alt="Wishlist with used and store prices">
  <img src="docs/bilder/preisverlauf-handy.webp" width="32%" alt="Price history of a game over several weeks">
</p>

- **Scan the case:** point the camera at the barcode, confirm the game, done. Unknown codes are looked up online.
- **Keep an eye on your wishes:** the price of a used disc next to the store price, discounts included.
- **Track prices:** a history for each game and an alert for all-time lows, prices well below the usual, or prices below your own limit.

### And more

- **Find gaps:** games you played digitally that also exist on disc
- **Plan:** shopping list, to-do list in your own order, and backlog
- **Install:** runs as an app on phone and desktop, and you can read your data offline
- **Retrace:** every change is logged, and game matches can be undone
- **Take it with you:** export as CSV and JSON, plus a weekly backup

## Technology

| Area | Used |
|---|---|
| Frontend | React, TypeScript, Vite, installable as a PWA |
| Backend | Cloudflare Worker with Hono, TypeScript |
| Database | Cloudflare D1 (SQLite) |
| Automation | Cron Triggers for the nightly sync, GitHub Actions for prices, backup and deployment |
| Quality | more than 2,200 automated tests, including measurements of database costs |

Three challenges that make the project interesting:

- **10 milliseconds of computing time.** That is all the free plan allows per call, so the nightly sync is split into small steps that keep their progress in the database.
- **Suggest instead of guess.** Every source names games slightly differently. The app only matches clear hits by itself and asks about everything else.
- **An interface that can fail at any time.** There is no official access to trophies. If it breaks, all data stays in place and the app remains usable.

## How it was made

Trophytracker was built with [Claude Code](https://claude.com/claude-code). Requirements, decisions and acceptance were mine; the code was written in dialogue with the AI.

It is based on a detailed [specification](docs/spec/README.md) that records what was built, why, and which approaches were dropped after measuring them. It is complemented by the [lessons](docs/lehren.md) learned from mistakes and the [rules](CLAUDE.md) the AI works by.

## Run it yourself

Trophytracker is made for one person and runs in your own Cloudflare account, on the free plan. The [guides](docs/anleitung/README.md) cover setup, usage and operation (in German).

## Notes

- The connection to the PlayStation Network is **unofficial** and may change or stop working at any time.
- This project is not affiliated with Sony Interactive Entertainment. “PlayStation” is a trademark of Sony Interactive Entertainment.
- The screenshots show real games with made-up data. Covers, trophy icons and game titles belong to their respective owners and are not covered by this project's license.

The source code is available under the [MIT License](LICENSE).
