import {
  layerContributions,
  layerFactor,
  mrFromCbr,
  requiredLayerThickness,
  roundUpTo,
  solveSn,
  trafficEsals,
  zrFromReliability,
  CBR_CORRELATION_LIMIT,
  type LayerKey,
  type SnParams,
  type SnSolution,
  type TrafficResult,
} from "./aashto";

/** Everything the user enters for one design. Numbers are kept as typed text so blanks stay blank. */
export type ProjectData = {
  name: string;
  university: string;
  course: string;
  engineer: string;
  location: string;

  w18: string;
  w18Source: "user" | "traffic";
  p0: string;
  pt: string;
  reliability: string;
  zrMode: "auto" | "manual";
  zr: string;
  so: string;

  mr: string;
  mrSource: "user" | "cbr";
  cbr: string;

  a1: string;
  a2: string;
  a3: string;
  m2: string;
  m3: string;
  /** Resilient modulus of the base and subbase (psi), used by the layered analysis. */
  ebs: string;
  esb: string;

  /** Thicknesses in inches. */
  d1: string;
  d2: string;
  d3: string;
  solveFor: "none" | "layered" | LayerKey;
  min1: string;
  max1: string;
  min2: string;
  max2: string;
  min3: string;
  max3: string;
  /** Rounding increment in inches for a calculated thickness; "0" = none. */
  rounding: string;

  aadt: string;
  heavyPct: string;
  growth: string;
  years: string;
  dd: string;
  ld: string;
  tf: string;
};

export type FieldKey = keyof ProjectData;

export function emptyProject(): ProjectData {
  return {
    name: "",
    university: "",
    course: "",
    engineer: "",
    location: "",
    w18: "",
    w18Source: "user",
    p0: "",
    pt: "",
    reliability: "",
    zrMode: "auto",
    zr: "",
    so: "",
    mr: "",
    mrSource: "user",
    cbr: "",
    a1: "",
    a2: "",
    a3: "",
    m2: "",
    m3: "",
    ebs: "",
    esb: "",
    d1: "",
    d2: "",
    d3: "",
    solveFor: "layered",
    min1: "",
    max1: "",
    min2: "",
    max2: "",
    min3: "",
    max3: "",
    rounding: "0.5",
    aadt: "",
    heavyPct: "",
    growth: "",
    years: "",
    dd: "",
    ld: "",
    tf: "",
  };
}

/** A worked example the user can load on request. Never applied silently. */
export function exampleProject(): ProjectData {
  return {
    ...emptyProject(),
    name: "Example — Rural Arterial Section",
    w18: "5000000",
    p0: "4.2",
    pt: "2.5",
    reliability: "95",
    so: "0.45",
    mr: "7500",
    cbr: "5",
    a1: "0.44",
    a2: "0.14",
    a3: "0.11",
    m2: "1.0",
    m3: "1.0",
    ebs: "30000",
    esb: "15000",
    d1: "6",
    d2: "8",
    solveFor: "layered",
    min1: "3",
    min2: "6",
    min3: "6",
    rounding: "0.5",
    aadt: "12000",
    heavyPct: "12",
    growth: "3",
    years: "20",
    dd: "0.5",
    ld: "0.9",
    tf: "0.9",
  };
}

/** Rebuilds a project from stored JSON, ignoring anything that is not a known text field. */
export function projectFromJson(value: unknown): ProjectData {
  const base = emptyProject();
  if (value == null || typeof value !== "object") return base;
  const record = value as Record<string, unknown>;
  const out: Record<string, string> = { ...base };
  for (const key of Object.keys(base)) {
    const v = record[key];
    if (typeof v === "string") out[key] = v;
  }
  const merged = out as ProjectData;
  if (merged.w18Source !== "traffic") merged.w18Source = "user";
  if (merged.zrMode !== "manual") merged.zrMode = "auto";
  if (merged.mrSource !== "cbr") merged.mrSource = "user";
  if (!["none", "layered", "d1", "d2", "d3"].includes(merged.solveFor)) merged.solveFor = "layered";
  return merged;
}

export function num(text: string): number | null {
  const t = text.trim().replace(/,/g, "");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export type FieldError = {
  field: FieldKey;
  code: "required" | "invalid" | "positive" | "non_negative" | "range" | "pt_lt_p0" | "min_gt_max";
  min?: number;
  max?: number;
};

export type ValueSource = "user" | "calculated" | "estimated";

export type LayerIssue =
  | { code: "negative"; layer: LayerKey; raw: number }
  | { code: "raised_to_min"; layer: LayerKey; min: number; needed: number }
  | { code: "exceeds_max"; layer: LayerKey; max: number; value: number }
  | { code: "below_min"; layer: LayerKey; min: number; value: number }
  | { code: "above_max"; layer: LayerKey; max: number; value: number }
  | { code: "layered_unsolvable" }
  | { code: "inadequate"; deficit: number; extra: Record<LayerKey, number> };

export type PlacedLayer = { raw: number; rounded: number; final: number };

export type Results = {
  errors: FieldError[];
  warnings: { field: FieldKey; code: "so_typical" | "cbr_limit" | "pt_typical" }[];
  dpsi: number | null;
  zr: number | null;
  zrSource: ValueSource;
  mr: number | null;
  mrSource: ValueSource;
  w18: number | null;
  w18Source: ValueSource;
  snParams: SnParams | null;
  sn: SnSolution | null;
  requiredSn: number | null;

  layerErrors: FieldError[];
  coefficientsReady: boolean;
  /** Final thicknesses in inches, including the calculated layer. */
  d: Record<LayerKey, number | null>;
  solved: { layer: LayerKey; raw: number; rounded: number; final: number } | null;
  /** Layered analysis: SN required above the base (sn1), above the subbase (sn2) and above the subgrade (sn3). */
  layered: {
    sn1: number;
    sn2: number;
    sn3: number;
    d1: PlacedLayer;
    d2: PlacedLayer;
    d3: PlacedLayer;
  } | null;
  contributions: [number, number, number] | null;
  providedSn: number | null;
  adequate: boolean | null;
  totalIn: number | null;
  issues: LayerIssue[];

  trafficErrors: FieldError[];
  traffic: TrafficResult | null;
};

function need(
  data: ProjectData,
  field: FieldKey,
  errors: FieldError[],
  rule: { min?: number; max?: number; positive?: boolean; nonNegative?: boolean } = {},
): number | null {
  const raw = data[field];
  if (raw.trim() === "") {
    errors.push({ field, code: "required" });
    return null;
  }
  const v = num(raw);
  if (v === null) {
    errors.push({ field, code: "invalid" });
    return null;
  }
  if (rule.positive && !(v > 0)) {
    errors.push({ field, code: "positive" });
    return null;
  }
  if (rule.nonNegative && v < 0) {
    errors.push({ field, code: "non_negative" });
    return null;
  }
  if ((rule.min !== undefined && v < rule.min) || (rule.max !== undefined && v > rule.max)) {
    const e: FieldError = { field, code: "range" };
    if (rule.min !== undefined) e.min = rule.min;
    if (rule.max !== undefined) e.max = rule.max;
    errors.push(e);
    return null;
  }
  return v;
}

function optional(
  data: ProjectData,
  field: FieldKey,
  errors: FieldError[],
): number | null {
  const raw = data[field];
  if (raw.trim() === "") return null;
  const v = num(raw);
  if (v === null) {
    errors.push({ field, code: "invalid" });
    return null;
  }
  if (v < 0) {
    errors.push({ field, code: "non_negative" });
    return null;
  }
  return v;
}

const LAYERS: readonly LayerKey[] = ["d1", "d2", "d3"];
const MIN_FIELD: Record<LayerKey, FieldKey> = { d1: "min1", d2: "min2", d3: "min3" };
const MAX_FIELD: Record<LayerKey, FieldKey> = { d1: "max1", d2: "max2", d3: "max3" };

export function computeAll(data: ProjectData): Results {
  const errors: FieldError[] = [];
  const warnings: Results["warnings"] = [];

  // ---- Structural number inputs ----
  const w18 = need(data, "w18", errors, { positive: true });
  const p0 = need(data, "p0", errors, { min: 1.5, max: 5 });
  const pt = need(data, "pt", errors, { min: 1.5, max: 5 });
  let dpsi: number | null = null;
  if (p0 !== null && pt !== null) {
    if (pt >= p0) errors.push({ field: "pt", code: "pt_lt_p0" });
    else dpsi = p0 - pt;
  }
  if (pt !== null && (pt < 2 || pt > 3)) warnings.push({ field: "pt", code: "pt_typical" });

  let zr: number | null = null;
  let zrSource: ValueSource = "user";
  if (data.zrMode === "manual") {
    zr = need(data, "zr", errors, { min: -5, max: 0 });
  } else {
    const r = need(data, "reliability", errors, { min: 50, max: 99.99 });
    if (r !== null) zr = zrFromReliability(r);
    zrSource = "calculated";
  }
  const so = need(data, "so", errors, { min: 0.01, max: 1 });
  if (so !== null && (so < 0.3 || so > 0.5)) warnings.push({ field: "so", code: "so_typical" });

  let mr: number | null = null;
  let mrSource: ValueSource = "user";
  if (data.mrSource === "cbr") {
    const cbr = need(data, "cbr", errors, { positive: true });
    if (cbr !== null) {
      mr = mrFromCbr(cbr);
      if (cbr > CBR_CORRELATION_LIMIT) warnings.push({ field: "cbr", code: "cbr_limit" });
    }
    mrSource = "estimated";
  } else {
    mr = need(data, "mr", errors, { positive: true });
  }

  let snParams: SnParams | null = null;
  let sn: SnSolution | null = null;
  if (w18 !== null && dpsi !== null && zr !== null && so !== null && mr !== null) {
    snParams = { zr, so, dpsi, mr };
    sn = solveSn(w18, snParams);
  }
  const requiredSn = sn?.ok ? sn.sn : null;

  // ---- Layers ----
  const layerErrors: FieldError[] = [];
  const a1 = need(data, "a1", layerErrors, { positive: true });
  const a2 = need(data, "a2", layerErrors, { positive: true });
  const a3 = need(data, "a3", layerErrors, { positive: true });
  const m2 = need(data, "m2", layerErrors, { positive: true });
  const m3 = need(data, "m3", layerErrors, { positive: true });
  const coefficientsReady =
    a1 !== null && a2 !== null && a3 !== null && m2 !== null && m3 !== null;

  const mins = {} as Record<LayerKey, number>;
  const maxs = {} as Record<LayerKey, number | null>;
  for (const layer of LAYERS) {
    const mn = optional(data, MIN_FIELD[layer], layerErrors) ?? 0;
    const mx = optional(data, MAX_FIELD[layer], layerErrors);
    if (mx !== null && mn > mx) layerErrors.push({ field: MAX_FIELD[layer], code: "min_gt_max" });
    mins[layer] = mn;
    maxs[layer] = mx;
  }

  const entered = {} as Record<LayerKey, number | null>;
  for (const layer of LAYERS) {
    entered[layer] =
      data.solveFor === layer || data.solveFor === "layered"
        ? null
        : need(data, layer, layerErrors, { nonNegative: true });
  }
  const ebs = data.solveFor === "layered" ? need(data, "ebs", layerErrors, { positive: true }) : null;
  const esb = data.solveFor === "layered" ? need(data, "esb", layerErrors, { positive: true }) : null;

  const d: Record<LayerKey, number | null> = { ...entered };
  const issues: LayerIssue[] = [];
  let solved: Results["solved"] = null;
  let layered: Results["layered"] = null;
  let contributions: Results["contributions"] = null;
  let provided: number | null = null;
  let adequate: boolean | null = null;
  let totalIn: number | null = null;

  if (coefficientsReady) {
    const c = { a1, a2, a3, m2, m3 };
    const target = data.solveFor;
    const othersKnown = LAYERS.every((l) => l === target || entered[l] !== null);

    if (target === "layered") {
      if (snParams && w18 !== null && requiredSn !== null && ebs !== null && esb !== null) {
        // SN needed above a layer = SN from the design equation with that layer's modulus as MR.
        const above = (modulus: number): number | null => {
          const s = solveSn(w18, { ...snParams, mr: modulus });
          if (s.ok) return s.sn;
          return s.reason === "below_range" ? 0 : null;
        };
        const sn1 = above(ebs);
        const sn2 = above(esb);
        if (sn1 === null || sn2 === null) {
          issues.push({ code: "layered_unsolvable" });
        } else {
          const inc = num(data.rounding) ?? 0;
          const place = (layer: LayerKey, raw: number): PlacedLayer => {
            const rounded = roundUpTo(Math.max(raw, 0), inc);
            let final = rounded;
            if (final < mins[layer]) {
              issues.push({ code: "raised_to_min", layer, min: mins[layer], needed: rounded });
              final = mins[layer];
            }
            const mx = maxs[layer];
            if (mx !== null && final > mx) {
              issues.push({ code: "exceeds_max", layer, max: mx, value: final });
            }
            return { raw, rounded, final };
          };
          const p1 = place("d1", sn1 / c.a1);
          const p2 = place("d2", (sn2 - c.a1 * p1.final) / (c.a2 * c.m2));
          const p3 = place(
            "d3",
            (requiredSn - c.a1 * p1.final - c.a2 * c.m2 * p2.final) / (c.a3 * c.m3),
          );
          layered = { sn1, sn2, sn3: requiredSn, d1: p1, d2: p2, d3: p3 };
          d.d1 = p1.final;
          d.d2 = p2.final;
          d.d3 = p3.final;
        }
      }
    } else if (target !== "none" && othersKnown && requiredSn !== null) {
      const others = { d1: entered.d1 ?? 0, d2: entered.d2 ?? 0, d3: entered.d3 ?? 0 };
      const raw = requiredLayerThickness(target, requiredSn, c, others);
      const inc = num(data.rounding) ?? 0;
      const rounded = roundUpTo(Math.max(raw, 0), inc);
      let final = rounded;
      if (raw < 0) issues.push({ code: "negative", layer: target, raw });
      if (final < mins[target]) {
        issues.push({ code: "raised_to_min", layer: target, min: mins[target], needed: rounded });
        final = mins[target];
      }
      const mx = maxs[target];
      if (mx !== null && final > mx) {
        issues.push({ code: "exceeds_max", layer: target, max: mx, value: final });
      }
      solved = { layer: target, raw, rounded, final };
      d[target] = final;
    }

    for (const layer of LAYERS) {
      if (layer === target) continue;
      const v = entered[layer];
      if (v === null) continue;
      if (v < mins[layer]) issues.push({ code: "below_min", layer, min: mins[layer], value: v });
      const mx = maxs[layer];
      if (mx !== null && v > mx) issues.push({ code: "above_max", layer, max: mx, value: v });
    }

    if (d.d1 !== null && d.d2 !== null && d.d3 !== null) {
      const t = { d1: d.d1, d2: d.d2, d3: d.d3 };
      contributions = layerContributions(c, t);
      provided = contributions[0] + contributions[1] + contributions[2];
      totalIn = t.d1 + t.d2 + t.d3;
      if (requiredSn !== null) {
        adequate = provided >= requiredSn - 1e-6;
        if (!adequate) {
          const deficit = requiredSn - provided;
          issues.push({
            code: "inadequate",
            deficit,
            extra: {
              d1: deficit / layerFactor(c, "d1"),
              d2: deficit / layerFactor(c, "d2"),
              d3: deficit / layerFactor(c, "d3"),
            },
          });
        }
      }
    }
  }

  // ---- Traffic ----
  const trafficErrors: FieldError[] = [];
  const aadt = need(data, "aadt", trafficErrors, { positive: true });
  const heavyPct = need(data, "heavyPct", trafficErrors, { min: 0, max: 100 });
  const growth = need(data, "growth", trafficErrors, { min: -20, max: 50 });
  const years = need(data, "years", trafficErrors, { min: 1, max: 100 });
  const dd = need(data, "dd", trafficErrors, { min: 0.01, max: 1 });
  const ld = need(data, "ld", trafficErrors, { min: 0.01, max: 1 });
  const tf = need(data, "tf", trafficErrors, { positive: true });
  const traffic =
    aadt !== null &&
    heavyPct !== null &&
    growth !== null &&
    years !== null &&
    dd !== null &&
    ld !== null &&
    tf !== null
      ? trafficEsals({ aadt, heavyPct, growthPct: growth, years, dd, ld, tf })
      : null;

  return {
    errors,
    warnings,
    dpsi,
    zr,
    zrSource,
    mr,
    mrSource,
    w18,
    w18Source: data.w18Source === "traffic" ? "calculated" : "user",
    snParams,
    sn,
    requiredSn,
    layerErrors,
    coefficientsReady,
    d,
    solved,
    layered,
    contributions,
    providedSn: provided,
    adequate,
    totalIn,
    issues,
    trafficErrors,
    traffic,
  };
}

/** Compact result stored beside a saved project for lists and the dashboard. */
export type ResultSnapshot = {
  requiredSn: number | null;
  providedSn: number | null;
  adequate: boolean | null;
  d1: number | null;
  d2: number | null;
  d3: number | null;
  totalIn: number | null;
};

export function snapshot(r: Results): ResultSnapshot {
  return {
    requiredSn: r.requiredSn,
    providedSn: r.providedSn,
    adequate: r.adequate,
    d1: r.d.d1,
    d2: r.d.d2,
    d3: r.d.d3,
    totalIn: r.totalIn,
  };
}

export function snapshotFromJson(value: unknown): ResultSnapshot {
  const rec = (value != null && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const n = (k: string) => (typeof rec[k] === "number" ? (rec[k] as number) : null);
  const a = rec["adequate"];
  return {
    requiredSn: n("requiredSn"),
    providedSn: n("providedSn"),
    adequate: typeof a === "boolean" ? a : null,
    d1: n("d1"),
    d2: n("d2"),
    d3: n("d3"),
    totalIn: n("totalIn"),
  };
}
