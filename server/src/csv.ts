export type CsvValue = string | number | boolean | null | undefined;

export function csvEscape(value: CsvValue): string {
  if (value === null || value === undefined) return "";
  const s = typeof value === "boolean" ? (value ? "1" : "0") : String(value);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function csvRow(values: readonly CsvValue[]): string {
  return values.map(csvEscape).join(",");
}

export function buildCsv(header: readonly string[], rows: readonly (readonly CsvValue[])[]): string {
  const lines = [header.join(",")];
  for (const row of rows) lines.push(csvRow(row));
  return `${lines.join("\n")}\n`;
}
