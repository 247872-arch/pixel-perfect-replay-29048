import { fmt, fmtInt, fmtTrim } from "@/lib/format";

import { num, type ProjectData, type Results } from "./model";

/**
 * The thickness calculation written out with the numbers used, one line per step.
 * Plain ASCII so the same lines print in the PDF report.
 */
export function layerSteps(data: ProjectData, r: Results): string[] {
  const a1 = num(data.a1);
  const a2 = num(data.a2);
  const a3 = num(data.a3);
  const m2 = num(data.m2);
  const m3 = num(data.m3);
  if (a1 === null || a2 === null || a3 === null || m2 === null || m3 === null) return [];
  const out: string[] = [];
  const f = (v: number) => fmt(v, 2);
  const c = (v: number) => fmtTrim(v, 3);

  if (r.layered) {
    const { sn1, sn2, sn3, d1, d2, d3 } = r.layered;
    out.push(`SN1 (equation solved with MR = EBS = ${fmtInt(num(data.ebs))} psi) = ${f(sn1)}`);
    out.push(`D1 >= SN1 / a1 = ${f(sn1)} / ${c(a1)} = ${f(d1.raw)} in  ->  use D1 = ${f(d1.final)} in`);
    out.push(`SN2 (equation solved with MR = ESB = ${fmtInt(num(data.esb))} psi) = ${f(sn2)}`);
    out.push(
      `D2 >= (SN2 - a1 x D1) / (a2 x m2) = (${f(sn2)} - ${c(a1)} x ${f(d1.final)}) / (${c(a2)} x ${c(m2)}) = ${f(d2.raw)} in  ->  use D2 = ${f(d2.final)} in`,
    );
    out.push(`SN3 (equation solved with subgrade MR = ${fmtInt(r.mr)} psi) = ${f(sn3)}`);
    out.push(
      `D3 >= (SN3 - a1 x D1 - a2 x m2 x D2) / (a3 x m3) = (${f(sn3)} - ${c(a1)} x ${f(d1.final)} - ${c(a2)} x ${c(m2)} x ${f(d2.final)}) / (${c(a3)} x ${c(m3)}) = ${f(d3.raw)} in  ->  use D3 = ${f(d3.final)} in`,
    );
  } else if (r.solved && r.requiredSn !== null) {
    const n = r.solved.layer === "d1" ? "1" : r.solved.layer === "d2" ? "2" : "3";
    const factor = n === "1" ? `a1 = ${c(a1)}` : n === "2" ? `a2 x m2 = ${c(a2 * m2)}` : `a3 x m3 = ${c(a3 * m3)}`;
    out.push(
      `D${n} = (SN required - SN of the other layers) / (${factor}) = ${f(r.solved.raw)} in  ->  use D${n} = ${f(r.solved.final)} in`,
    );
  }

  if (r.contributions && r.providedSn !== null && r.d.d1 !== null && r.d.d2 !== null && r.d.d3 !== null) {
    const [s1, s2, s3] = r.contributions;
    out.push(
      `SN provided = a1 x D1 + a2 x m2 x D2 + a3 x m3 x D3 = ${c(a1)} x ${f(r.d.d1)} + ${c(a2)} x ${c(m2)} x ${f(r.d.d2)} + ${c(a3)} x ${c(m3)} x ${f(r.d.d3)} = ${f(s1)} + ${f(s2)} + ${f(s3)} = ${f(r.providedSn)}`,
    );
    if (r.requiredSn !== null && r.adequate !== null) {
      out.push(
        `Check: SN provided ${f(r.providedSn)} ${r.adequate ? ">=" : "<"} SN required ${f(r.requiredSn)}  ->  ${r.adequate ? "adequate" : "NOT adequate"}`,
      );
    }
  }
  return out;
}
