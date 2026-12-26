# Beaver Drug Daily KPI Dashboard: notes for Claude sessions

A wall-display scorecard for Beaver Drug Floral and Gift: Rx processed and vaccines, yesterday and month to date, each against the same date last month. Adaire Baltzer built it and keeps its project record; Colby Limb owns the beaver-drug GitHub organization and is setting up the store TV. Read this and README.md before changing anything, and ask before going ahead if something here doesn't fit what you're asked to do.

## Where it runs

- Live: https://beaver-drug.github.io/Daily-KPI-Dashboard/ (GitHub Pages, `main` branch, root). Add `?mode=dashboard` or `?mode=screensaver` to force a view.
- This repository is public because free GitHub Pages requires it. Never add anything private: no patient data, names, tokens or internal links.
- The store TV runs it on a Raspberry Pi in kiosk mode: `kiosk/kiosk.sh` and `docs/raspberry-pi-kiosk.md`.

## How the data gets here

1. PioneerRx at the Beaver store emails the report "BVR - Daily KPI Export" (saved search "BVR KPI Dashboard") every night at 11:30 PM Mountain to the Reports shared mailbox. Counts only; no patient columns.
2. The Power Automate flow "Beaver KPI nightly" (under Adaire's account) runs the Office Script in `automation/beaver-nightly-script.ts` to count it, then commits a new row to `data/daily.csv` ("Nightly update: ..." commits). Setup: `docs/power-automate-setup.md`.
3. `index.html` reads `data/daily.csv` (`date,rx,vaccines`) and draws the scorecard. Counting rules are at the top of `assets/ingest.js`.
4. `upload.html` is the manual fallback if a night is missed: drop the PioneerRx export and it saves the day's totals.

## Rules

- Keep Beaver completely separate from Nambe. Never copy Nambe's data or settings in, and never change Nambe's PioneerRx searches or schedules.
- Don't hand-edit past rows in `data/daily.csv` unless Adaire or Colby asks; the nightly flow owns it. Pull before you push, because the flow commits to `main` every night.
- The flow's GitHub token is a fine-grained token limited to this repository (Contents read/write), stored only in the flow. Never put it in the repository or a chat.

## Making a change

- Work on a branch and open a pull request with a plain description of what changed, why and who asked. Adaire's project notes are updated from pull requests. Merging to `main` publishes the page within a few minutes.
- After a change, open the live page and check today's numbers still show.
