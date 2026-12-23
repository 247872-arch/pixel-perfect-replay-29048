// AASHTO 1993 flexible pavement design: pure calculation functions.
// Units: thickness in inches, MR in psi, W18 in 18-kip ESALs.

export const MM_PER_IN = 25.4;
export const CM_PER_IN = 2.54;

export type ThicknessUnit = "in" | "mm" | "cm";

export function fromInches(valueIn: number, unit: ThicknessUnit): number {
  if (unit === "mm") return valueIn * MM_PER_IN;
  if (unit === "cm") return valueIn * CM_PER_IN;
  return valueIn;
}

export function toInches(value: number, unit: ThicknessUnit): number {
  if (unit === "mm") return value / MM_PER_IN;
  if (unit === "cm") return value / CM_PER_IN;
  return value;
}

/** Inverse of the standard normal CDF (Acklam's rational approximation, |error| < 1.2e-9). */
export function normInv(p: number): number {
  if (!(p > 0 && p < 1)) return NaN;
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2,
    -3.066479806614716e1, 2.506628277459239,
  ] as const;
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1,
    -1.328068155288572e1,
  ] as const;
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734,
    4.374664141464968, 2.938163982698783,
  ] as const;
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416,
  ] as const;
  const pLow = 0.02425;
  if (p < pLow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (p > 1 - pLow) {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    return (
      -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  const q = p - 0.5;
  const r = q * q;
  return (
    ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
  );
}

/** ZR for a reliability in percent, e.g. 95 -> -1.645. */
export function zrFromReliability(reliabilityPct: number): number {
  return -normInv(reliabilityPct / 100);
}

/** Heukelom & Klomp correlation quoted in the AASHTO 1993 Guide: MR (psi) = 1500 x CBR. */
export const CBR_TO_MR_FACTOR = 1500;
export const CBR_CORRELATION_LIMIT = 10;
export function mrFromCbr(cbr: number): number {
  return CBR_TO_MR_FACTOR * cbr;
}

export type SnParams = {
  zr: number;
  so: number;
  /** Initial serviceability minus terminal serviceability. */
  dpsi: number;
  /** Subgrade resilient modulus, psi. */
  mr: number;
};

/** Right-hand side of the AASHTO 1993 flexible design equation: log10(W18) carried by a given SN. */
export function logW18ForSn(sn: number, p: SnParams): number {
  const x = sn + 1;
  return (
    p.zr * p.so +
    9.36 * Math.log10(x) -
    0.2 +
    Math.log10(p.dpsi / (4.2 - 1.5)) / (0.4 + 1094 / Math.pow(x, 5.19)) +
    2.32 * Math.log10(p.mr) -
    8.07
  );
}

export type SnTerms = {
  reliability: number;
  structural: number;
  serviceability: number;
  subgrade: number;
};

export function snTerms(sn: number, p: SnParams): SnTerms {
  const x = sn + 1;
  return {
    reliability: p.zr * p.so,
    structural: 9.36 * Math.log10(x) - 0.2,
    serviceability: Math.log10(p.dpsi / 2.7) / (0.4 + 1094 / Math.pow(x, 5.19)),
    subgrade: 2.32 * Math.log10(p.mr) - 8.07,
  };
}

export type SnSolution =
  | {
      ok: true;
      sn: number;
      iterations: number;
      /** log10(W18) the solved SN carries. */
      logW18: number;
      /** Difference between carried and required log10(W18). */
      residual: number;
    }
  | { ok: false; reason: "below_range" | "above_range" };

export const SN_SEARCH_MIN = 0;
export const SN_SEARCH_MAX = 20;

/** Solves the design equation for SN by bisection on [0, 20]. */
export function solveSn(w18: number, p: SnParams): SnSolution {
  const target = Math.log10(w18);
  const f = (sn: number) => logW18ForSn(sn, p) - target;
  let lo = SN_SEARCH_MIN;
  let hi = SN_SEARCH_MAX;
  if (f(lo) >= 0) return { ok: false, reason: "below_range" };
  if (f(hi) < 0) return { ok: false, reason: "above_range" };
  let iterations = 0;
  while (hi - lo > 1e-7 && iterations < 200) {
    const mid = (lo + hi) / 2;
    if (f(mid) >= 0) hi = mid;
    else lo = mid;
    iterations += 1;
  }
  const sn = hi;
  const logW18 = logW18ForSn(sn, p);
  return { ok: true, sn, iterations, logW18, residual: logW18 - target };
}

export type LayerCoefficients = { a1: number; a2: number; a3: number; m2: number; m3: number };
export type LayerThicknesses = { d1: number; d2: number; d3: number };

/** Structural number contributed by each layer: [a1*D1, a2*m2*D2, a3*m3*D3]. */
export function layerContributions(
  c: LayerCoefficients,
  d: LayerThicknesses,
): [number, number, number] {
  return [c.a1 * d.d1, c.a2 * c.m2 * d.d2, c.a3 * c.m3 * d.d3];
}

export function providedSn(c: LayerCoefficients, d: LayerThicknesses): number {
  const [s1, s2, s3] = layerContributions(c, d);
  return s1 + s2 + s3;
}

export type LayerKey = "d1" | "d2" | "d3";

/** SN per inch of a layer (a for asphalt, a*m for granular layers). */
export function layerFactor(c: LayerCoefficients, layer: LayerKey): number {
  if (layer === "d1") return c.a1;
  if (layer === "d2") return c.a2 * c.m2;
  return c.a3 * c.m3;
}

/** Thickness the chosen layer needs so the structure reaches requiredSn. Can be negative. */
export function requiredLayerThickness(
  layer: LayerKey,
  requiredSn: number,
  c: LayerCoefficients,
  others: LayerThicknesses,
): number {
  const withoutLayer = providedSn(c, { ...others, [layer]: 0 });
  return (requiredSn - withoutLayer) / layerFactor(c, layer);
}

/** Rounds a thickness up to the next increment (0 = no rounding). */
export function roundUpTo(value: number, increment: number): number {
  if (!(increment > 0)) return value;
  return Math.ceil(value / increment - 1e-9) * increment;
}

export type TrafficInputs = {
  aadt: number;
  /** Heavy vehicles, percent of AADT. */
  heavyPct: number;
  /** Annual growth, percent. */
  growthPct: number;
  years: number;
  /** Directional distribution factor, 0-1. */
  dd: number;
  /** Lane distribution factor, 0-1. */
  ld: number;
  /** ESALs per heavy vehicle (truck factor). */
  tf: number;
};

export type TrafficResult = {
  heavyPerDay: number;
  designLaneHeavyPerDay: number;
  firstYearEsal: number;
  growthFactor: number;
  w18: number;
};

/** Cumulative design-lane ESALs with compound growth. */
export function trafficEsals(t: TrafficInputs): TrafficResult {
  const g = t.growthPct / 100;
  const heavyPerDay = t.aadt * (t.heavyPct / 100);
  const designLaneHeavyPerDay = heavyPerDay * t.dd * t.ld;
  const firstYearEsal = designLaneHeavyPerDay * 365 * t.tf;
  const growthFactor = g === 0 ? t.years : (Math.pow(1 + g, t.years) - 1) / g;
  return {
    heavyPerDay,
    designLaneHeavyPerDay,
    firstYearEsal,
    growthFactor,
    w18: firstYearEsal * growthFactor,
  };
}
