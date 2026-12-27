import { describe, expect, it } from "vitest";

import { analyzeReport, quoteInDocument, squash } from "@/lib/analyzer/compare";
import type { AiReport } from "@/lib/analyzer/types";

type V = AiReport["values"][number];
const v = (key: V["key"], value: number, unit: V["unit"], quote: string): V => ({ key, value, unit, quote, location: "Page 1" });

const DOC = `Design ESALs W18 = 5,000,000
Reliability R = 95 %   So = 0.45
p0 = 4.2  pt = 2.5
Subgrade MR = 7500 psi
a1 = 0.44 a2 = 0.14 a3 = 0.11 m2 = 1.0 m3 = 1.0
D1 = 165 mm D2 = 6 in D3 = 9.5 in
Required SN = 5.20`;

const FULL: V[] = [
  v("w18", 5000000, "ESAL", "W18 = 5,000,000"),
  v("reliability", 95, "percent", "Reliability R = 95 %"),
  v("so", 0.45, "none", "So = 0.45"),
  v("p0", 4.2, "none", "p0 = 4.2"),
  v("pt", 2.5, "none", "pt = 2.5"),
  v("mr", 7500, "psi", "MR = 7500 psi"),
  v("a1", 0.44, "none", "a1 = 0.44"),
  v("a2", 0.14, "none", "a2 = 0.14"),
  v("a3", 0.11, "none", "a3 = 0.11"),
  v("m2", 1, "none", "m2 = 1.0"),
  v("m3", 1, "none", "m3 = 1.0"),
  v("d1", 165, "mm", "D1 = 165 mm"),
  v("d2", 6, "in", "D2 = 6 in"),
  v("d3", 9.5, "in", "D3 = 9.5 in"),
  v("sn", 5.2, "none", "Required SN = 5.20"),
];

describe("report analyzer checks", () => {
  it("matches quotes across line wraps and spacing", () => {
    expect(quoteInDocument("Reliability  R = 95 %\nSo = 0.45", squash(DOC))).toBe(true);
    expect(quoteInDocument("Required SN = 4.74", squash(DOC))).toBe(false);
  });

  it("recalculates the required SN from the report's own inputs and flags a different reported SN", () => {
    const a = analyzeReport({ values: FULL }, DOC);
    const required = a.derived.find((d) => d.key === "requiredSn");
    expect(required?.value).toBeCloseTo(4.736, 2);
    const sn = a.comparisons.find((c) => c.key === "sn");
    expect(sn?.status).toBe("differs");
    expect(sn?.diff).toBeCloseTo(5.2 - 4.736, 2);
  });

  it("converts millimetres to inches before summing the layers", () => {
    const a = analyzeReport({ values: FULL }, DOC);
    const d1 = a.values.find((x) => x.key === "d1");
    expect(d1?.normalized).toBeCloseTo(165 / 25.4, 6);
    expect(d1?.converted).toBe(true);
    const provided = a.derived.find((d) => d.key === "providedSn");
    expect(provided?.value).toBeCloseTo(0.44 * (165 / 25.4) + 0.14 * 6 + 0.11 * 9.5, 6);
    expect(a.adequacy?.adequate).toBe(true);
    expect(a.adequacy?.requiredFrom).toBe("calculated");
  });

  it("does not calculate anything from a value that is missing", () => {
    const a = analyzeReport({ values: FULL.filter((x) => x.key !== "so" && x.key !== "m3") }, DOC);
    expect(a.missing).toContain("so");
    expect(a.derived.find((d) => d.key === "requiredSn")).toMatchObject({ value: null, missing: ["so"] });
    expect(a.derived.find((d) => d.key === "providedSn")).toMatchObject({ value: null, missing: ["m3"] });
    // With no recalculated SN, adequacy cannot be judged because the layers are incomplete too.
    expect(a.adequacy).toBeNull();
  });

  it("ignores a value whose quote is not in the document", () => {
    const invented = FULL.map((x) => (x.key === "w18" ? v("w18", 9000000, "ESAL", "W18 = 9,000,000") : x));
    const a = analyzeReport({ values: invented }, DOC);
    expect(a.values.find((x) => x.key === "w18")?.verified).toBe(false);
    expect(a.derived.find((d) => d.key === "requiredSn")?.value).toBeNull();
  });

  it("estimates MR from CBR only when the report gives no MR, and labels it as an estimate", () => {
    const doc = DOC.replace("Subgrade MR = 7500 psi", "Subgrade CBR = 5 %");
    const values = FULL.filter((x) => x.key !== "mr").concat(v("cbr", 5, "percent", "CBR = 5 %"));
    const a = analyzeReport({ values }, doc);
    expect(a.derived.find((d) => d.key === "mr")).toMatchObject({ value: 7500, source: "estimated" });
    expect(a.derived.find((d) => d.key === "requiredSn")).toMatchObject({ source: "estimated" });
  });

  it("flags a terminal serviceability that is not below the initial one", () => {
    const doc = DOC.replace("pt = 2.5", "pt = 4.5");
    const values = FULL.map((x) => (x.key === "pt" ? v("pt", 4.5, "none", "pt = 4.5") : x));
    const a = analyzeReport({ values }, doc);
    expect(a.checks).toContainEqual({ code: "pt_not_below_p0", severity: "error" });
    expect(a.derived.find((d) => d.key === "requiredSn")?.value).toBeNull();
  });
});
