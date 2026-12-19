/**
 * Strict RFC-4180 CSV parser for @tth/analysis.
 * Rejects malformed quotes and mismatched column counts.
 */

export interface ParsedCsv {
  readonly headers: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

export function parseCsv(input: string): ParsedCsv {
  const text = input.replace(/^\uFEFF/, "");
  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let quotedField = false;
  let closedQuote = false;
  let fieldStarted = false;

  const endField = (): void => {
    row.push(field);
    field = "";
    quotedField = false;
    closedQuote = false;
    fieldStarted = false;
  };
  const endRecord = (): void => {
    endField();
    records.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
          closedQuote = true;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (closedQuote) {
      if (ch === ",") {
        endField();
      } else if (ch === "\r") {
        if (text[i + 1] === "\n") {
          i += 1;
        }
        endRecord();
      } else if (ch === "\n") {
        endRecord();
      } else {
        throw new Error(`Unexpected character after closing quote at offset ${i}`);
      }
      continue;
    }

    if (ch === '"') {
      if (fieldStarted) {
        throw new Error(`Unexpected quote inside unquoted CSV field at offset ${i}`);
      }
      inQuotes = true;
      quotedField = true;
      fieldStarted = true;
    } else if (ch === ",") {
      endField();
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") {
        i += 1;
      }
      endRecord();
    } else if (ch === "\n") {
      endRecord();
    } else {
      field += ch;
      fieldStarted = true;
    }
  }

  if (inQuotes) {
    throw new Error("Unterminated quoted field in CSV");
  }

  if (closedQuote || fieldStarted || row.length > 0 || quotedField) {
    endRecord();
  }

  // Drop trailing blank lines if present
  while (
    records.length > 0 &&
    records[records.length - 1]!.length === 1 &&
    records[records.length - 1]![0] === ""
  ) {
    records.pop();
  }

  if (records.length === 0) {
    throw new Error("CSV input is empty");
  }

  const headers = records[0]!;
  const rows = records.slice(1);
  for (let r = 0; r < rows.length; r += 1) {
    if (rows[r]!.length !== headers.length) {
      throw new Error(
        `CSV row ${r + 2} has ${rows[r]!.length} columns; expected ${headers.length}`,
      );
    }
  }

  return { headers, rows };
}
