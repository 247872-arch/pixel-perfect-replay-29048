import { describe, expect, it } from "vitest";

import {
  fromInches,
  logW18ForSn,
  mrFromCbr,
  providedSn,
  requiredLayerThickness,
  roundUpTo,
  solveSn,
  trafficEsals,
  zrFromReliability,
} from "@/lib/pavement/aashto";
import { computeAll, emptyProject, exampleProject } from "@/lib/pavement/model";

describe("AASHTO 1993 structural number", () => {
  it("converts reliability to ZR", () => {
    expect(zrFromReliability(95)).toBeCloseTo(-1.645, 3);
    expect(zrFromReliability(90)).toBeCloseTo(-1.282, 3);
    expect(zrFromReliability(50)).toBeCloseTo(0, 6);
  });

  it("solves the AASHTO Guide nomograph example (W18=5e6, R=95%, So=0.35, MR=5000 psi, dPSI=1.9) to SN = 5.0", () => {
    const p = { zr: -1.645, so: 0.35, dpsi: 1.9, mr: 5000 };
    const s = solveSn(5_000_000, p);
    expect(s.ok).toBe(true);
    if (!s.ok) return;
    expect(s.sn).toBeCloseTo(5.0, 1);
    // The solved SN satisfies the design equation.
    expect(logW18ForSn(s.sn, p)).toBeCloseTo(Math.log10(5_000_000), 5);
  });

  it("reports traffic outside the solvable range instead of guessing", () => {
    const p = { zr: -1.645, so: 0.45, dpsi: 1.7, mr: 7500 };
    expect(solveSn(1e-6, p)).toEqual({ ok: false, reason: "below_range" });
    expect(solveSn(1e30, p)).toEqual({ ok: false, reason: "above_range" });
  });
});

describe("layer thickness", () => {
  const c = { a1: 0.44, a2: 0.14, a3: 0.11, m2: 1, m3: 1 };

  it("applies SN = a1 D1 + a2 m2 D2 + a3 m3 D3", () => {
    expect(providedSn(c, { d1: 6, d2: 8, d3: 10 })).toBeCloseTo(2.64 + 1.12 + 1.1, 9);
  });

  it("solves the remaining layer and rounds up", () => {
    const raw = requiredLayerThickness("d3", 5, c, { d1: 6, d2: 8, d3: 0 });
    expect(raw).toBeCloseTo((5 - 2.64 - 1.12) / 0.11, 9);
    expect(roundUpTo(raw, 0.5)).toBe(11.5);
    expect(roundUpTo(11.5, 0.5)).toBe(11.5);
  });

  it("converts inches to millimetres and centimetres", () => {
    expect(fromInches(4, "mm")).toBeCloseTo(101.6, 9);
    expect(fromInches(4, "cm")).toBeCloseTo(10.16, 9);
  });
});

describe("traffic ESALs", () => {
  it("accumulates design-lane ESALs with compound growth", () => {
    const t = trafficEsals({ aadt: 10000, heavyPct: 10, growthPct: 4, years: 20, dd: 0.5, ld: 0.9, tf: 1.2 });
    const gf = (Math.pow(1.04, 20) - 1) / 0.04;
    expect(t.growthFactor).toBeCloseTo(gf, 9);
    expect(t.w18).toBeCloseTo(10000 * 0.1 * 0.5 * 0.9 * 365 * 1.2 * gf, 3);
  });

  it("uses the design period itself when growth is zero", () => {
    const t = trafficEsals({ aadt: 1000, heavyPct: 10, growthPct: 0, years: 15, dd: 1, ld: 1, tf: 1 });
    expect(t.growthFactor).toBe(15);
  });
});

describe("project model", () => {
  it("never fills in missing inputs: an empty project has no result", () => {
    const r = computeAll(emptyProject());
    expect(r.requiredSn).toBeNull();
    expect(r.providedSn).toBeNull();
    expect(r.errors.some((e) => e.field === "w18" && e.code === "required")).toBe(true);
  });

  it("marks MR from CBR as estimated with MR = 1500 x CBR", () => {
    expect(mrFromCbr(5)).toBe(7500);
    const r = computeAll({ ...exampleProject(), mrSource: "cbr", cbr: "5" });
    expect(r.mr).toBe(7500);
    expect(r.mrSource).toBe("estimated");
  });

  it("designs the example so the provided SN meets the required SN", () => {
    const r = computeAll({ ...exampleProject(), solveFor: "d3" });
    expect(r.requiredSn).not.toBeNull();
    expect(r.adequate).toBe(true);
    expect(r.solved?.layer).toBe("d3");
    expect(r.providedSn!).toBeGreaterThanOrEqual(r.requiredSn!);
  });

  it("explains a negative required thickness and a failed manual check", () => {
    const thick = computeAll({ ...exampleProject(), solveFor: "d3", d1: "20", d2: "20" });
    expect(thick.issues.some((i) => i.code === "negative")).toBe(true);
    const thin = computeAll({ ...exampleProject(), solveFor: "none", d1: "2", d2: "4", d3: "4" });
    expect(thin.adequate).toBe(false);
    expect(thin.issues.some((i) => i.code === "inadequate")).toBe(true);
  });

  it("rejects a terminal serviceability that is not below the initial one", () => {
    const r = computeAll({ ...exampleProject(), p0: "2.5", pt: "2.5" });
    expect(r.errors.some((e) => e.code === "pt_lt_p0")).toBe(true);
    expect(r.requiredSn).toBeNull();
  });
});

describe("layered analysis (all three thicknesses)", () => {
  it("sizes each layer so the structure above every layer carries its required SN", () => {
    const data = {
      ...emptyProject(),
      w18: "5000000",
      p0: "4.2",
      pt: "2.5",
      reliability: "95",
      so: "0.45",
      mr: "7500",
      a1: "0.44",
      a2: "0.14",
      a3: "0.11",
      m2: "1.0",
      m3: "1.0",
      ebs: "30000",
      esb: "15000",
      solveFor: "layered" as const,
      rounding: "0.5",
    };
    const r = computeAll(data);
    expect(r.layerErrors).toEqual([]);
    const l = r.layered;
    expect(l).not.toBeNull();
    if (!l || !r.snParams) return;
    // Each SN satisfies the design equation with that layer's modulus.
    expect(logW18ForSn(l.sn1, { ...r.snParams, mr: 30000 })).toBeCloseTo(Math.log10(5e6), 5);
    expect(logW18ForSn(l.sn2, { ...r.snParams, mr: 15000 })).toBeCloseTo(Math.log10(5e6), 5);
    expect(l.sn1).toBeLessThan(l.sn2);
    expect(l.sn2).toBeLessThan(l.sn3);
    // D1* >= SN1/a1, rounded up to 0.5 in.
    expect(l.d1.final).toBe(roundUpTo(l.sn1 / 0.44, 0.5));
    expect(0.44 * l.d1.final).toBeGreaterThanOrEqual(l.sn1);
    expect(0.44 * l.d1.final + 0.14 * l.d2.final).toBeGreaterThanOrEqual(l.sn2 - 1e-9);
    expect(r.providedSn).toBeGreaterThanOrEqual(l.sn3 - 1e-9);
    expect(r.adequate).toBe(true);
    console.log("layered example", l.sn1.toFixed(3), l.sn2.toFixed(3), l.sn3.toFixed(3), r.d);
  });

  it("raises a layer to its minimum thickness and says so", () => {
    const r = computeAll({ ...exampleProject(), solveFor: "layered", min2: "12" });
    expect(r.d.d2).toBe(12);
    expect(r.issues.some((i) => i.code === "raised_to_min" && i.layer === "d2")).toBe(true);
  });
});
