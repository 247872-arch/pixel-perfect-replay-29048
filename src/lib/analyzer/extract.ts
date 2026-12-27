// Reads the text out of an uploaded PDF or spreadsheet, in the browser.

import { MAX_TEXT_CHARS } from "./types";

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const ACCEPTED_EXTENSIONS = [".pdf", ".xlsx", ".xls", ".csv"] as const;

export type ExtractError = "unsupported" | "too_large" | "no_text" | "unreadable";
export type Extraction =
  | {
      ok: true;
      kind: "pdf" | "sheet";
      text: string;
      /** Pages (PDF) or sheets (spreadsheet) read. */
      parts: number;
      /** Characters found before trimming to the analysis limit. */
      totalChars: number;
      truncated: boolean;
    }
  | { ok: false; error: ExtractError };

function fileKind(name: string): "pdf" | "sheet" | null {
  const lower = name.toLowerCase();
  if (lower.endsWith(".pdf")) return "pdf";
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls") || lower.endsWith(".csv")) return "sheet";
  return null;
}

async function pdfText(data: ArrayBuffer): Promise<{ text: string; parts: number }> {
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: new Uint8Array(data) });
  const doc = await task.promise;
  const parts = doc.numPages;
  const pages: string[] = [];
  for (let n = 1; n <= doc.numPages; n += 1) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    let line = "";
    for (const item of content.items) {
      if (!("str" in item)) continue;
      line += item.str;
      line += item.hasEOL ? "\n" : " ";
    }
    pages.push(`[Page ${n}]\n${line.trim()}`);
  }
  await task.destroy();
  return { text: pages.join("\n\n"), parts };
}

async function sheetText(data: ArrayBuffer): Promise<{ text: string; parts: number }> {
  const XLSX = await import("xlsx");
  const book = XLSX.read(data, { type: "array" });
  const sheets: string[] = [];
  for (const name of book.SheetNames) {
    const sheet = book.Sheets[name];
    if (!sheet) continue;
    const csv = XLSX.utils
      .sheet_to_csv(sheet, { blankrows: false })
      .split("\n")
      .map((row) => row.replace(/,+$/, ""))
      .filter((row) => row.trim() !== "")
      .join("\n");
    if (csv.trim() !== "") sheets.push(`[Sheet: ${name}]\n${csv}`);
  }
  return { text: sheets.join("\n\n"), parts: book.SheetNames.length };
}

export async function extractText(file: File): Promise<Extraction> {
  const kind = fileKind(file.name);
  if (!kind) return { ok: false, error: "unsupported" };
  if (file.size > MAX_FILE_BYTES) return { ok: false, error: "too_large" };
  try {
    const data = await file.arrayBuffer();
    const { text, parts } = kind === "pdf" ? await pdfText(data) : await sheetText(data);
    const body = text.replace(/\[(Page \d+|Sheet: [^\]]*)\]/g, "").replace(/\s+/g, "");
    if (body.length < 20) return { ok: false, error: "no_text" };
    const truncated = text.length > MAX_TEXT_CHARS;
    return {
      ok: true,
      kind,
      text: truncated ? text.slice(0, MAX_TEXT_CHARS) : text,
      parts,
      totalChars: text.length,
      truncated,
    };
  } catch (e) {
    console.error(e);
    return { ok: false, error: "unreadable" };
  }
}
