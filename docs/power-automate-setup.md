# Nightly automation: Power Automate setup (Beaver Drug)

Goal: every night PioneerRx emails the CSV, and a Power Automate flow turns it into one new line in `data/daily.csv` in the GitHub repo `beaver-drug/Daily-KPI-Dashboard`. The dashboard re-reads that file every 10 minutes.

```
PioneerRx email (11:30 PM Mountain)
  -> shared mailbox "Reports"
  -> Power Automate flow (trigger: new email, subject match)
  -> Excel Online "Run script" (counts the CSV)
  -> GitHub API: read data/daily.csv, merge, write it back
  -> dashboard updates
```

**Do not reuse Nambe's flow or token.** Make a separate flow, a separate token and a separate workbook for Beaver.

## What you need before you start
- A Power Automate account that can use the **HTTP** action. It is a *premium* connector, shown with a diamond icon. Add an HTTP step in the designer: if it shows a "Premium" label, check that your license allows it (ask IT/your boss, or see whether Nambe's flow already uses it under your tenant).
- A SharePoint or OneDrive spot for a small Excel file.
- A GitHub **fine-grained personal access token** for this repo only (part 1).

## Part 1. GitHub token (one time)
1. On github.com, open your profile menu → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Name: `Beaver KPI flow`. Resource owner: **beaver-drug**. Expiration: the longest allowed (set a calendar reminder to renew it).
3. Repository access: **Only select repositories → Daily-KPI-Dashboard**.
4. Permissions → Repository permissions → **Contents: Read and write**. Nothing else.
5. Generate, copy the token once, and paste it only into Power Automate (part 4). Never paste it into chat.
(If the organization requires approval for fine-grained tokens, an owner approves it under the organization settings.)

## Part 2. Excel workbook and script
1. In OneDrive (or SharePoint) create a blank workbook named **BVR KPI Backup.xlsx**. (Built Dec 17, 2026 in Adaire's OneDrive, Documents folder.)
2. Open it in **Excel for the web** → **Automate** tab → **New script**.
3. Delete the sample code, paste the entire contents of `automation/beaver-nightly-script.ts` (from this repo), and **Save script** as `Beaver nightly`. Do not try to run it from the editor; it needs inputs from the flow. (If the script can't create its "Daily" backup table, the flow still works; the script reports that in its summary.) If you type the script instead of pasting it, the editor auto-closes brackets and adds extra closing braces across lines, which is why the repo copy keeps each function's body on its own readable block but avoids backslash escapes. The Excel editor accepts only arrow functions in array callbacks (`map`, `forEach`, `some`); the older `function (x) {}` style shows a red error. A clean editor shows no red marks in the scrollbar.

## Part 3. Build the flow
*Status: built, saved and turned **On** on Dec 17, 2026 at about 10:20 PM Central. First real run expected around 12:30 AM Central on Dec 18 (check Run history). Note: a newly saved flow turns itself On, so switch it Off if it is unfinished.*

Go to make.powerautomate.com → **Create → Automated cloud flow**. Name it `Beaver KPI nightly`. Choose any trigger, then replace it with the steps below.

1. **Trigger:** *When a new email arrives in a shared mailbox (V2)* (Office 365 Outlook).
   - Original Mailbox Address: `reports@therpgrx.com`
   - Folder: the subfolder your Outlook rule moves the Beaver email into. As built: **Inbox > Beaver > KPI Dashboard** (pick it with the folder icon).
   - Only with Attachments: **Yes**. Include Attachments: **Yes**
   - Subject Filter: `BVR - Daily KPI Export Scheduled Delivery`
   - Settings (the `...` menu) → **Concurrency control** on, degree **1**.
2. **Compose**, rename it `Export text`. Expression (Expression tab):
   `base64ToString(first(triggerOutputs()?['body/attachments'])?['contentBytes'])`
3. **HTTP**, rename it `Get current file`:
   - Method `GET`
   - URI `https://api.github.com/repos/beaver-drug/Daily-KPI-Dashboard/contents/data/daily.csv?ref=main`
   - Headers: `Authorization` = `Bearer <your token>`, `Accept` = `application/vnd.github+json`, `X-GitHub-Api-Version` = `2022-11-28`, `User-Agent` = `beaver-kpi-flow`
   - Settings → **Secure Inputs** and **Secure Outputs** on.
4. **Compose**, rename it `Current text`. Expression:
   `base64ToString(replace(replace(body('Get_current_file')?['content'], decodeUriComponent('%0A'), ''), decodeUriComponent('%0D'), ''))`
5. **Run script** (Excel Online (Business)), rename it `Run script`:
   Location/Document Library/File = your **BVR KPI Backup.xlsx**, Script = the script you saved (it shows as `Script` in the list if you did not rename it; do not pick the Nambe script), `exportCsv` = output of `Export text`, `currentDailyCsv` = output of `Current text`.
6. **Condition:** `outputs('Run_script')?['body/result/daysUpdated']` is greater than `0`.
   - **If yes:** add **HTTP**, rename it `Save file`, with Secure Inputs/Outputs on:
     - Method `PUT`, same URI as step 3 (without `?ref=main`), same four headers
     - Body:
       ```
       {
         "message": "Nightly update: @{outputs('Run_script')?['body/result/summary']}",
         "content": "@{base64(outputs('Run_script')?['body/result/dailyCsv'])}",
         "sha": "@{body('Get_current_file')?['sha']}",
         "branch": "main"
       }
       ```
   - **If no:** send yourself an email saying the export had no prescriptions (a closed day).
7. **Failure alert:** add **Send an email (V2)** to you after the condition. Open its `...` menu → **Configure run after** → tick **has failed** and **has timed out** and untick *is successful*. Put the flow run link and `result()` in the body so you can see what failed. (Tip: wrap steps 2 to 6 in a **Scope** named `Try` and run the alert after the scope.)
8. Save.

## Part 4. Test
1. Make sure the token is pasted into the two HTTP headers with Secure Inputs on.
2. First real test is tonight's email: it arrives around **12:30 AM Central** (11:30 PM Mountain). Check **My flows → Beaver KPI nightly → Run history** in the morning. Success shows green and the dashboard header says "Data through <yesterday>".
3. To test sooner, forward the earlier test email to the Reports mailbox. Keep the subject (a forwarded subject begins "FW:", which the filter should still match). **A test with the 2 PM partial-day file writes a partial Dec 17 to the live page until tonight's full run replaces it.**
4. Confirm the result: open `https://github.com/beaver-drug/Daily-KPI-Dashboard/blob/main/data/daily.csv`, then the dashboard within about 10 minutes. Compare the day's total with PioneerRx.

## Things to know
- A date in the export **replaces** that date; every other day is kept, so re-running never double-counts.
- On a day with no prescriptions (Sunday) the script returns 0 days and the flow does not write. The dashboard may show an amber "waiting" pill until the next day with data.
- The token expires. When it does the flow fails with a 401 and emails you; make a new token and paste it into the two HTTP steps.
- If the email arrives in a different mailbox folder, change the trigger's Folder setting.
