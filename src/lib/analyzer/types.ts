import { z } from "zod";

/** Design values the analyzer looks for in an uploaded report. */
export const PARAM_KEYS = [
  "w18",
  "reliability",
  "zr",
  "so",
  "p0",
  "pt",
  "dpsi",
  "cbr",
  "mr",
  "a1",
  "a2",
  "a3",
  "m2",
  "m3",
  "sn",
  "snProvided",
  "d1",
  "d2",
  "d3",
] as const;
export type ParamKey = (typeof PARAM_KEYS)[number];

export const UNITS = ["none", "in", "mm", "cm", "m", "psi", "ksi", "MPa", "kPa", "percent", "ESAL"] as const;
export type Unit = (typeof UNITS)[number];

export const SEVERITIES = ["error", "warning", "info"] as const;

/** What the AI returns. Every value carries the exact text it was read from. */
export const aiReportSchema = z.object({
  isPavementReport: z.boolean(),
  documentType: z.string(),
  summary: z.string(),
  values: z.array(
    z.object({
      key: z.enum(PARAM_KEYS),
      value: z.number(),
      unit: z.enum(UNITS),
      quote: z.string(),
      location: z.string(),
    }),
  ),
  findings: z.array(
    z.object({
      severity: z.enum(SEVERITIES),
      title: z.string(),
      detail: z.string(),
      evidence: z.string(),
    }),
  ),
  recommendations: z.array(z.string()),
});
export type AiReport = z.infer<typeof aiReportSchema>;

export const MAX_TEXT_CHARS = 120_000;

export const analyzeInputSchema = z.object({
  text: z.string().min(1).max(MAX_TEXT_CHARS),
  fileName: z.string().max(200),
  lang: z.enum(["en", "ar"]),
});
export type AnalyzeInput = z.infer<typeof analyzeInputSchema>;

export type AnalyzeFailure = "not_configured" | "credits" | "busy" | "blocked" | "failed";
export type AnalyzeResult = { ok: true; report: AiReport } | { ok: false; reason: AnalyzeFailure };
