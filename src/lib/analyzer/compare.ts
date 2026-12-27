// Checks an uploaded report against the app's own AASHTO 1993 engine.
// Everything here is plain arithmetic on values that were read from the document; nothing is assumed.

import {
  CBR_CORRELATION_LIMIT,
  mrFromCbr,
  providedSn,
  solveSn,
  toInches,
  zrFromReliability,
} from "@/lib/pavement/aashto";

import { PARAM_KEYS, type AiReport, type ParamKey, type Unit } from "./types";

export const PSI_PER_MPA = 145.0377;

/** Text with spaces, line breaks and case removed, so a quote can be matched across PDF line wraps. */
export function squash(text: string): string {
  return text.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
}

/** True when the quote really appears in the document text. */
export function quoteInDocument(quote: string, squashedDoc: string): boolean {
  const q = squash(quote);
  return q.length >= 2 && squashedDoc.includes(q);
}

export type ExtractedValue = {
  key: ParamKey;
  /** As written in the report. */
  value: number;
  unit: Unit;
  quote: string;
  location: string;
  /** The quote was found word for word in the uploaded file. */
  verified: boolean;
  /** Value in the app's units (in, psi, %), or null when the unit cannot be converted. */
  normalized: number | null;
  converted: boolean;
};

const THICKNESS: readonly ParamKey[] = ["d1", "d2", "d3"];

function normalize(key: ParamKey, value: number, unit: Unit): { normalized: number | null; converted: boolean } {
  if (THICKNESS.includes(key)) {
    if (unit === "in") return { normalized: value, converted: false };
    if (unit === "mm" || unit === "cm") return { normalized: toInches(value, unit), converted: true };
    if (unit === "m") return { normalized: toInches(value * 100, "cm"), converted: true };
    return { normalized: null, converted: false };
  }
  if (key === "mr") {
    if (unit === "psi") return { normalized: value, converted: false };
    if (unit === "ksi") return { normalized: value * 1000, converted: true };
    if (unit === "MPa") return { normalized: value * PSI_PER_MPA, converted: true };
    if (unit === "kPa") return { normalized: (value / 1000) * PSI_PER_MPA, converted: true };
    return { normalized: null, converted: false };
  }
  if (key === "reliability" && value > 0 && value <= 1) return { normalized: value * 100, converted: true };
  return { normalized: value, converted: false };
}

export type DerivedKey = "dpsi" | "zr" | "mr" | "requiredSn" | "providedSn";
export type Derived = {
  key: DerivedKey;
  value: number | null;
  source: "calculated" | "estimated";
  /** Report values the result was calculated from. */
  from: ParamKey[];
  /** Report values that would be needed but were not found. */
  missing: ParamKey[];
};

export type ComparisonKey = "sn" | "snProvided" | "zr" | "mr" | "dpsi";
export type Comparison = {
  key: ComparisonKey;
  reported: number;
  calculated: number;
  diff: number;
  status: "match" | "differs";
  /** The app's figure is a correlation estimate, so a difference is not an error by itself. */
  estimate: boolean;
};

export type Check =
  | { code: "pt_not_below_p0"; severity: "error" }
  | { code: "so_range"; severity: "warning" }
  | { code: "m_range"; severity: "warning"; key: "m2" | "m3" }
  | { code: "reliability_range"; severity: "error" }
  | { code: "zr_positive"; severity: "error" }
  | { code: "cbr_limit"; severity: "warning" }
  | { code: "not_positive"; severity: "error"; key: ParamKey }
  | { code: "unit_unclear"; severity: "warning"; key: ParamKey }
  | { code: "sn_unsolvable"; severity: "warning" };

export type Adequacy = {
  provided: number;
  required: number;
  /** Where the required SN came from. */
  requiredFrom: "calculated" | "reported";
  adequate: boolean;
};

export type Analysis = {
  values: ExtractedValue[];
  missing: ParamKey[];
  derived: Derived[];
  comparisons: Comparison[];
  adequacy: Adequacy | null;
  checks: Check[];
};

const TOLERANCE: Record<ComparisonKey, number> = { sn: 0.1, snProvided: 0.05, zr: 0.02, dpsi: 0.011, mr: 0 };

/**
 * Runs the app's AASHTO 1993 engine on the values the AI read from the report.
 * A value is used only when its quote was found in the document and its unit is known.
 */
export function analyzeReport(report: Pick<AiReport, "values">, documentText: string): Analysis {
  const doc = squash(documentText);
  const seen = new Set<ParamKey>();
  const values: ExtractedValue[] = [];
  for (const v of report.values) {
    if (seen.has(v.key) || !Number.isFinite(v.value)) continue;
    seen.add(v.key);
    values.push({ ...v, verified: quoteInDocument(v.quote, doc), ...normalize(v.key, v.value, v.unit) });
  }
  const missing = PARAM_KEYS.filter((k) => !seen.has(k));
  const checks: Check[] = [];

  const usable = new Map<ParamKey, number>();
  for (const v of values) {
    if (v.normalized === null) checks.push({ code: "unit_unclear", severity: "warning", key: v.key });
    else if (v.verified) usable.set(v.key, v.normalized);
  }
  const get = (k: ParamKey): number | null => usable.get(k) ?? null;

  for (const k of ["w18", "so", "cbr", "mr", "a1", "a2", "a3", "m2", "m3", "sn", "snProvided"] as const) {
    const v = get(k);
    if (v !== null && !(v > 0)) {
      checks.push({ code: "not_positive", severity: "error", key: k });
      usable.delete(k);
    }
  }
  for (const k of THICKNESS) {
    const v = get(k);
    if (v !== null && v < 0) {
      checks.push({ code: "not_positive", severity: "error", key: k });
      usable.delete(k);
    }
  }

  const p0 = get("p0");
  const pt = get("pt");
  const so = get("so");
  const cbr = get("cbr");
  const w18 = get("w18");
  let reliability = get("reliability");
  if (reliability !== null && !(reliability >= 50 && reliability < 100)) {
    checks.push({ code: "reliability_range", severity: "error" });
    reliability = null;
  }
  let zrReported = get("zr");
  if (zrReported !== null && zrReported > 0) {
    checks.push({ code: "zr_positive", severity: "error" });
    zrReported = null;
  }
  if (so !== null && (so < 0.3 || so > 0.5)) checks.push({ code: "so_range", severity: "warning" });
  for (const k of ["m2", "m3"] as const) {
    const m = get(k);
    if (m !== null && (m < 0.4 || m > 1.4)) checks.push({ code: "m_range", severity: "warning", key: k });
  }
  if (cbr !== null && cbr > CBR_CORRELATION_LIMIT) checks.push({ code: "cbr_limit", severity: "warning" });

  const derived: Derived[] = [];
  const comparisons: Comparison[] = [];
  const compare = (key: ComparisonKey, reported: number | null, calculated: number | null, estimate = false) => {
    if (reported === null || calculated === null) return;
    const diff = reported - calculated;
    const tol = key === "mr" ? 0.05 * calculated : TOLERANCE[key];
    comparisons.push({ key, reported, calculated, diff, status: Math.abs(diff) <= tol ? "match" : "differs", estimate });
  };

  // Serviceability loss
  let dpsiCalc: number | null = null;
  if (p0 !== null && pt !== null) {
    if (pt >= p0) checks.push({ code: "pt_not_below_p0", severity: "error" });
    else dpsiCalc = p0 - pt;
  }
  derived.push({
    key: "dpsi",
    value: dpsiCalc,
    source: "calculated",
    from: ["p0", "pt"],
    missing: (["p0", "pt"] as const).filter((k) => get(k) === null),
  });
  const dpsiReported = get("dpsi");
  compare("dpsi", dpsiReported, dpsiCalc);
  const dpsi = dpsiCalc ?? (dpsiReported !== null && dpsiReported > 0 ? dpsiReported : null);

  // Standard normal deviate
  const zrCalc = reliability !== null ? zrFromReliability(reliability) : null;
  derived.push({
    key: "zr",
    value: zrCalc,
    source: "calculated",
    from: ["reliability"],
    missing: reliability === null ? ["reliability"] : [],
  });
  compare("zr", zrReported, zrCalc);
  const zr = zrCalc ?? zrReported;

  // Subgrade modulus
  const mrEst = cbr !== null ? mrFromCbr(cbr) : null;
  derived.push({ key: "mr", value: mrEst, source: "estimated", from: ["cbr"], missing: cbr === null ? ["cbr"] : [] });
  const mrReported = get("mr");
  compare("mr", mrReported, mrEst, true);
  const mr = mrReported ?? mrEst;

  // Required structural number from the design equation
  const snMissing: ParamKey[] = [];
  if (w18 === null) snMissing.push("w18");
  if (zr === null) snMissing.push("reliability");
  if (so === null) snMissing.push("so");
  if (dpsi === null) snMissing.push("p0", "pt");
  if (mr === null) snMissing.push("mr");
  let requiredSn: number | null = null;
  if (w18 !== null && zr !== null && so !== null && dpsi !== null && mr !== null) {
    const s = solveSn(w18, { zr, so, dpsi, mr });
    if (s.ok) requiredSn = s.sn;
    else checks.push({ code: "sn_unsolvable", severity: "warning" });
  }
  const snFrom: ParamKey[] = ["w18", zrCalc !== null ? "reliability" : "zr", "so"];
  snFrom.push(...(dpsiCalc !== null ? (["p0", "pt"] as const) : (["dpsi"] as const)));
  snFrom.push(mrReported !== null ? "mr" : "cbr");
  derived.push({
    key: "requiredSn",
    value: requiredSn,
    source: mrReported === null && mrEst !== null ? "estimated" : "calculated",
    from: snFrom,
    missing: snMissing,
  });
  compare("sn", get("sn"), requiredSn);

  // Structural number the reported layers provide
  const layerKeys = ["a1", "a2", "a3", "m2", "m3", "d1", "d2", "d3"] as const;
  const layerMissing = layerKeys.filter((k) => get(k) === null);
  let provided: number | null = null;
  if (layerMissing.length === 0) {
    const g = (k: ParamKey) => usable.get(k) ?? 0;
    provided = providedSn(
      { a1: g("a1"), a2: g("a2"), a3: g("a3"), m2: g("m2"), m3: g("m3") },
      { d1: g("d1"), d2: g("d2"), d3: g("d3") },
    );
  }
  derived.push({ key: "providedSn", value: provided, source: "calculated", from: [...layerKeys], missing: layerMissing });
  compare("snProvided", get("snProvided"), provided);

  let adequacy: Adequacy | null = null;
  const required = requiredSn ?? get("sn");
  if (provided !== null && required !== null) {
    adequacy = {
      provided,
      required,
      requiredFrom: requiredSn !== null ? "calculated" : "reported",
      adequate: provided >= required - 0.005,
    };
  }

  return { values, missing, derived, comparisons, adequacy, checks };
}
