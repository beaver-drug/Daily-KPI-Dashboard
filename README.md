# Beaver Drug Floral and Gift — Daily KPI Dashboard

A wall-display scorecard for Beaver Drug: Rx processed and vaccines, each compared with the same date last month.

- `index.html` is the dashboard (shown on the TV).
- `upload.html` is a manual fallback: drop the PioneerRx export and it saves the daily totals.
- `data/daily.csv` holds one row per day: `date,rx,vaccines`. Counts only, no patient data.
- `assets/ingest.js` holds the counting rules (see the comments at the top of the file).

While `data/daily.csv` starts with a `# SAMPLE` line, the page shows a "Sample data" badge. The first real upload replaces the sample.

Source report: PioneerRx saved search "BVR KPI Dashboard", report "BVR - Daily KPI Export" (columns Dispensed Date, Medication, Therapeutic Class), emailed nightly at 11:30 PM Mountain.
