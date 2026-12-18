/* Beaver Drug nightly KPI script (Office Script).
 *
 * Runs from Power Automate ("Run script" action in Excel Online (Business)).
 *   Inputs : exportCsv        = text of the PioneerRx attachment "BVR - Daily KPI Export.csv"
 *            currentDailyCsv  = current text of data/daily.csv from GitHub (may be empty)
 *   Returns: dailyCsv   = the full merged data/daily.csv text to write back
 *            daysUpdated = how many days the export contained
 *            summary    = short text such as "2026-12-17: 214 Rx, 5 vaccines"
 *
 * Counting rules (same as assets/ingest.js in the repo):
 *   rx       = every row with a readable Dispensed Date
 *   vaccines = rows whose Therapeutic Class contains VACCIN or TOXOID (case-insensitive)
 * A date in the export replaces that date in daily.csv; every other day is kept.
 * The script only parses text and updates the "Daily" table in this workbook (a backup
 * copy). It makes no web calls; Power Automate does the GitHub part.
 */

interface DayCounts { rx: number; vaccines: number; }
interface ScriptResult { dailyCsv: string; daysUpdated: number; summary: string; }

function main(workbook: ExcelScript.Workbook, exportCsv: string, currentDailyCsv: string): ScriptResult {
  const exportDays = summarizeExport(exportCsv);
  const exportKeys = Object.keys(exportDays).sort();

  const merged = parseDaily(currentDailyCsv);
  exportKeys.forEach(function (k) { merged[k] = exportDays[k]; });

  const dailyCsv = serializeDaily(merged);
  let summary = exportKeys.length === 0
    ? "No prescriptions with a readable date in the export (closed day?)."
    : exportKeys.map(function (k) { return k + ": " + exportDays[k].rx + " Rx, " + exportDays[k].vaccines + " vaccines"; }).join(" | ");

  // Backup copy in the workbook. A problem here must not stop the GitHub update.
  try {
    mirrorToTable(workbook, merged);
  } catch (e) {
    summary += " (workbook backup skipped: " + String(e) + ")";
  }

  return { dailyCsv: dailyCsv, daysUpdated: exportKeys.length, summary: summary };
}

// ---------- export parsing ----------
function summarizeExport(text: string): { [date: string]: DayCounts } {
  const rows = parseCsvRows(text);
  let hIdx = -1;
  let header: string[] = [];
  for (let r = 0; r < Math.min(rows.length, 30); r++) {
    const h = rows[r].map(norm);
    const hasDate = h.some(function (c) { return /date/.test(c); });
    const hasClass = h.some(function (c) { return /therapeutic|class/.test(c); });
    if (hasDate && hasClass) { hIdx = r; header = h; break; }
  }
  if (hIdx < 0) throw new Error("Could not find the header row (need a date column and a Therapeutic Class column).");

  const cDate = findCol(header, [/dispens.*date/, /fill.*date/, /date/]);
  const cClass = findCol(header, [/therapeutic\s*class/, /therapeutic/, /\bclass\b/]);
  if (cDate < 0 || cClass < 0) throw new Error("Missing Dispensed Date or Therapeutic Class column.");

  const days: { [date: string]: DayCounts } = {};
  for (let k = hIdx + 1; k < rows.length; k++) {
    const row = rows[k];
    const date = parseDate(row[cDate]);
    if (!date) continue; // blank lines, totals, footers
    if (!days[date]) days[date] = { rx: 0, vaccines: 0 };
    days[date].rx++;
    if (/vaccin|toxoid/i.test(row[cClass] || "")) days[date].vaccines++;
  }
  return days;
}

function parseCsvRows(text: string): string[][] {
  text = String(text || "").replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let q = false;
  let i = 0;
  while (i < text.length) {
    const c = text.charAt(i);
    if (q) {
      if (c === '"') {
        if (text.charAt(i + 1) === '"') { field += '"'; i += 2; continue; }
        q = false; i++; continue;
      }
      field += c; i++; continue;
    }
    if (c === '"') { q = true; i++; continue; }
    if (c === ",") { row.push(field); field = ""; i++; continue; }
    if (c === "\r") { i++; continue; }
    if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; i++; continue; }
    field += c; i++;
  }
  if (field !== "" || row.length > 0) { row.push(field); rows.push(row); }
  return rows;
}

function norm(s: string): string { return String(s == null ? "" : s).trim().toLowerCase(); }
function pad(n: number): string { return (n < 10 ? "0" : "") + n; }

function findCol(header: string[], patterns: RegExp[]): number {
  for (let p = 0; p < patterns.length; p++) {
    for (let i = 0; i < header.length; i++) { if (patterns[p].test(header[i])) return i; }
  }
  return -1;
}

// "11/9/2026", "11/09/26", "11/9/2026 3:14 PM", "2026-11-09"
function parseDate(s: string): string | null {
  s = String(s || "").trim();
  let y = 0, mo = 0, d = 0;
  let m = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2}|\d{4})\b/.exec(s);
  if (m) { mo = +m[1]; d = +m[2]; y = +m[3]; if (y < 100) y += 2000; }
  else {
    m = /^(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(s);
    if (!m) return null;
    y = +m[1]; mo = +m[2]; d = +m[3];
  }
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, mo - 1, d);
  if (dt.getMonth() !== mo - 1) return null;
  return y + "-" + pad(mo) + "-" + pad(d);
}

// ---------- data/daily.csv ----------
function parseDaily(text: string): { [date: string]: DayCounts } {
  const out: { [date: string]: DayCounts } = {};
  let sample = false;
  String(text || "").split(/\r?\n/).forEach(function (line) {
    const raw = line.trim();
    if (!raw) return;
    if (raw.charAt(0) === "#") { if (/sample/i.test(raw)) sample = true; return; }
    const c = raw.split(",").map(function (x) { return x.trim(); });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c[0])) return; // header or junk
    out[c[0]] = { rx: +c[1] || 0, vaccines: +c[2] || 0 };
  });
  return sample ? {} : out; // the first real run replaces sample data
}

function serializeDaily(days: { [date: string]: DayCounts }): string {
  const lines = ["date,rx,vaccines"];
  Object.keys(days).sort().forEach(function (k) { lines.push(k + "," + days[k].rx + "," + days[k].vaccines); });
  return lines.join("\n") + "\n";
}

// ---------- workbook backup ----------
function mirrorToTable(workbook: ExcelScript.Workbook, days: { [date: string]: DayCounts }): void {
  const keys = Object.keys(days).sort();
  if (keys.length === 0) return;
  let table = workbook.getTable("Daily");
  if (!table) {
    let sheet = workbook.getWorksheet("Daily");
    if (!sheet) sheet = workbook.addWorksheet("Daily");
    sheet.getRange("A1:C1").setValues([["Date", "RxProcessed", "Vaccines"]]);
    table = workbook.addTable(sheet.getRange("A1:C1"), true);
    table.setName("Daily");
  }
  const values: (string | number)[][] = keys.map(function (k) { return [k, days[k].rx, days[k].vaccines]; });
  const sheet2 = table.getWorksheet();
  const top = table.getHeaderRowRange().getCell(0, 0);
  // Write header + every day, then make the table cover exactly that range.
  sheet2.getRange("A1:C1").setValues([["Date", "RxProcessed", "Vaccines"]]);
  top.getOffsetRange(1, 0).getResizedRange(values.length - 1, 2).setValues(values);
  table.resize(top.getResizedRange(values.length, 2));
}
