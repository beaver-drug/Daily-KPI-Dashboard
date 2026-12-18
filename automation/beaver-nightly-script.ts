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
 *
 * Note: Office Scripts only accepts arrow functions in array callbacks (map, forEach, some),
 * and the script avoids backslash escapes so it can be typed into the editor safely.
 */
const CR = String.fromCharCode(13);
const LF = String.fromCharCode(10);
interface DayCounts {
  rx: number;
  vaccines: number;
}
interface ScriptResult {
  dailyCsv: string;
  daysUpdated: number;
  summary: string;
}
function main(workbook: ExcelScript.Workbook, exportCsv: string, currentDailyCsv: string): ScriptResult {
  const exportDays = summarizeExport(exportCsv);
  const exportKeys = Object.keys(exportDays).sort();
  const merged = parseDaily(currentDailyCsv);
  exportKeys.forEach((k) => {
    merged[k] = exportDays[k];
  });
  const dailyCsv = serializeDaily(merged);
  let summary =
    exportKeys.length === 0
      ? "No prescriptions with a readable date in the export (closed day?)."
      : exportKeys
          .map((k) => {
            return k + ": " + exportDays[k].rx + " Rx, " + exportDays[k].vaccines + " vaccines";
          })
          .join(" | ");
  try {
    mirrorToTable(workbook, merged);
  } catch (e) {
    summary += " (workbook backup skipped: " + String(e) + ")";
  }
  return { dailyCsv: dailyCsv, daysUpdated: exportKeys.length, summary: summary };
}
function summarizeExport(text: string): { [date: string]: DayCounts } {
  const rows = parseCsvRows(text);
  let hIdx = -1;
  let header: string[] = [];
  for (let r = 0; r < Math.min(rows.length, 30); r++) {
    const h = rows[r].map((x) => norm(x));
    const hasDate = h.some((c) => {
      return /date/.test(c);
    });
    const hasClass = h.some((c) => {
      return /therapeutic|class/.test(c);
    });
    if (hasDate && hasClass) {
      hIdx = r;
      header = h;
      break;
    }
  }
  if (hIdx < 0)
    throw new Error("Could not find the header row (need a date column and a Therapeutic Class column).");
  const cDate = findCol(header, [/dispens.*date/, /fill.*date/, /date/]);
  const cClass = findCol(header, [/therapeutic *class/, /therapeutic/, /class/]);
  if (cDate < 0 || cClass < 0) throw new Error("Missing Dispensed Date or Therapeutic Class column.");
  const days: { [date: string]: DayCounts } = {};
  for (let k = hIdx + 1; k < rows.length; k++) {
    const row = rows[k];
    const date = parseDate(row[cDate]);
    if (!date) continue;
    if (!days[date]) days[date] = { rx: 0, vaccines: 0 };
    days[date].rx++;
    if (/vaccin|toxoid/i.test(row[cClass] || "")) days[date].vaccines++;
  }
  return days;
}
function parseCsvRows(text: string): string[][] {
  text = String(text || "").replace(new RegExp("^" + String.fromCharCode(65279)), "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let q = false;
  let i = 0;
  while (i < text.length) {
    const c = text.charAt(i);
    if (q) {
      if (c === '"') {
        if (text.charAt(i + 1) === '"') {
          field += '"';
          i += 2;
          continue;
        }
        q = false;
        i++;
        continue;
      }
      field += c;
      i++;
      continue;
    }
    if (c === '"') {
      q = true;
      i++;
      continue;
    }
    if (c === ",") {
      row.push(field);
      field = "";
      i++;
      continue;
    }
    if (c === CR) {
      i++;
      continue;
    }
    if (c === LF) {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i++;
      continue;
    }
    field += c;
    i++;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}
function norm(s: string): string {
  return String(s == null ? "" : s)
    .trim()
    .toLowerCase();
}
function pad(n: number): string {
  return (n < 10 ? "0" : "") + n;
}
function findCol(header: string[], patterns: RegExp[]): number {
  for (let p = 0; p < patterns.length; p++) {
    for (let i = 0; i < header.length; i++) {
      if (patterns[p].test(header[i])) return i;
    }
  }
  return -1;
}
function parseDate(s: string): string | null {
  s = String(s || "").trim();
  let y = 0,
    mo = 0,
    d = 0;
  let m = /^([0-9]{1,2})[/.-]([0-9]{1,2})[/.-]([0-9]{4}|[0-9]{2})/.exec(s);
  if (m) {
    mo = +m[1];
    d = +m[2];
    y = +m[3];
    if (y < 100) y += 2000;
  } else {
    m = /^([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})/.exec(s);
    if (!m) return null;
    y = +m[1];
    mo = +m[2];
    d = +m[3];
  }
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, mo - 1, d);
  if (dt.getMonth() !== mo - 1) return null;
  return y + "-" + pad(mo) + "-" + pad(d);
}
function parseDaily(text: string): { [date: string]: DayCounts } {
  const out: { [date: string]: DayCounts } = {};
  let sample = false;
  String(text || "")
    .split(LF)
    .forEach((line) => {
      const raw = line.trim();
      if (!raw) return;
      if (raw.charAt(0) === "#") {
        if (/sample/i.test(raw)) sample = true;
        return;
      }
      const c = raw.split(",").map((x) => {
        return x.trim();
      });
      if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(c[0])) return;
      out[c[0]] = { rx: +c[1] || 0, vaccines: +c[2] || 0 };
    });
  return sample ? {} : out;
}
function serializeDaily(days: { [date: string]: DayCounts }): string {
  const lines = ["date,rx,vaccines"];
  Object.keys(days)
    .sort()
    .forEach((k) => {
      lines.push(k + "," + days[k].rx + "," + days[k].vaccines);
    });
  return lines.join(LF) + LF;
}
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
  const values: (string | number)[][] = keys.map((k) => {
    return [k, days[k].rx, days[k].vaccines];
  });
  const sheet2 = table.getWorksheet();
  const top = table.getHeaderRowRange().getCell(0, 0);
  sheet2.getRange("A1:C1").setValues([["Date", "RxProcessed", "Vaccines"]]);
  top
    .getOffsetRange(1, 0)
    .getResizedRange(values.length - 1, 2)
    .setValues(values);
  table.resize(top.getResizedRange(values.length, 2));
}
