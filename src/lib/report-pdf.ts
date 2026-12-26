import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

import { issueText, LAYER_NAME } from "@/components/design/ResultsPanel";
import { fmt, fmtInt, fmtTrim, inToMm } from "@/lib/format";
import { translate, type Translate } from "@/lib/i18n";
import { snTerms, type LayerKey } from "@/lib/pavement/aashto";
import { num, type ProjectData, type Results, type ValueSource } from "@/lib/pavement/model";
import { layerSteps } from "@/lib/pavement/steps";

const tEn: Translate = (key, vars) => translate("en", key, vars);
const SOURCE: Record<ValueSource, string> = { user: "Entered", calculated: "Calculated", estimated: "Estimated" };

/** The built-in PDF fonts only hold Latin characters. */
function latin(text: string): string {
  return text
    .replace(/[\u2014\u2013\u2212]/g, "-")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "")
    .trim();
}

const M = 15;
const PAGE_W = 210;
const PAGE_H = 297;
const INK: [number, number, number] = [32, 38, 52];
const MUTED: [number, number, number] = [105, 112, 125];
const FILL: Record<LayerKey | "subgrade", [number, number, number]> = {
  d1: [52, 56, 64],
  d2: [158, 150, 138],
  d3: [222, 200, 150],
  subgrade: [150, 110, 80],
};

export function buildReportPdf(data: ProjectData, r: Results): { blob: Blob; filename: string } {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  let y = M;

  const room = (h: number) => {
    if (y + h > PAGE_H - M - 8) {
      doc.addPage();
      y = M;
    }
  };
  const heading = (text: string) => {
    room(16);
    y += 4;
    doc.setFont("helvetica", "bold").setFontSize(12).setTextColor(...INK);
    doc.text(text, M, y);
    y += 1.5;
    doc.setDrawColor(215, 160, 40).setLineWidth(0.6).line(M, y, M + 18, y);
    y += 5;
  };
  const para = (text: string, opts: { mono?: boolean; size?: number; muted?: boolean } = {}) => {
    const size = opts.size ?? 9.5;
    doc.setFont(opts.mono ? "courier" : "helvetica", "normal").setFontSize(size);
    doc.setTextColor(...(opts.muted ? MUTED : INK));
    const lines = doc.splitTextToSize(latin(text), PAGE_W - 2 * M) as string[];
    const lh = size * 0.45;
    for (const line of lines) {
      room(lh);
      doc.text(line, M, y);
      y += lh;
    }
    y += 1;
  };
  const table = (head: string[], body: string[][], numericFrom = 1) => {
    const columnStyles: Record<number, { halign: "right" }> = {};
    for (let i = numericFrom; i < head.length; i += 1) columnStyles[i] = { halign: "right" };
    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M },
      head: [head],
      body: body.map((row) => row.map(latin)),
      theme: "grid",
      styles: { font: "helvetica", fontSize: 9, cellPadding: 1.6, textColor: INK, lineColor: [205, 208, 214], lineWidth: 0.15 },
      headStyles: { fillColor: INK, textColor: [255, 255, 255], fontStyle: "bold" },
      columnStyles,
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;
  };

  // ---- Title ----
  doc.setFont("helvetica", "bold").setFontSize(17).setTextColor(...INK);
  doc.text("Flexible Pavement Design Report", M, y + 5);
  y += 11;
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...MUTED);
  doc.text("AASHTO Guide for Design of Pavement Structures, 1993", M, y);
  const today = new Date();
  doc.text(
    today.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" }),
    PAGE_W - M,
    y,
    { align: "right" },
  );
  y += 3;
  doc.setDrawColor(...INK).setLineWidth(0.4).line(M, y, PAGE_W - M, y);
  y += 4;

  // ---- 1 Project ----
  const info: [string, string][] = [
    ["Project", data.name],
    ["University", data.university],
    ["Course", data.course],
    ["Engineer / student", data.engineer],
    ["Location", data.location],
  ];
  const shown = info.filter(([, v]) => latin(v) !== "");
  if (shown.length > 0) {
    heading("1. Project information");
    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M },
      body: shown.map(([k, v]) => [k, latin(v)]),
      theme: "plain",
      styles: { font: "helvetica", fontSize: 9.5, cellPadding: 1.2, textColor: INK },
      columnStyles: { 0: { cellWidth: 45, textColor: MUTED } },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 2;
  }

  // ---- 2 Inputs ----
  heading("2. Design input parameters");
  const inputs: string[][] = [
    ["Design traffic (18-kip ESALs)", "W18", fmtInt(r.w18), "ESAL", SOURCE[r.w18Source]],
    ["Initial serviceability", "p0", fmtTrim(num(data.p0), 2), "-", "Entered"],
    ["Terminal serviceability", "pt", fmtTrim(num(data.pt), 2), "-", "Entered"],
    ["Design serviceability loss", "dPSI = p0 - pt", fmt(r.dpsi, 2), "-", "Calculated"],
  ];
  if (data.zrMode === "auto") inputs.push(["Reliability", "R", fmtTrim(num(data.reliability), 2), "%", "Entered"]);
  inputs.push(["Standard normal deviate", "ZR", fmt(r.zr, 3), "-", SOURCE[r.zrSource]]);
  inputs.push(["Overall standard deviation", "So", fmtTrim(num(data.so), 3), "-", "Entered"]);
  if (data.mrSource === "cbr") inputs.push(["Subgrade CBR", "CBR", fmtTrim(num(data.cbr), 2), "%", "Entered"]);
  inputs.push([
    data.mrSource === "cbr" ? "Subgrade resilient modulus (MR = 1500 x CBR)" : "Subgrade resilient modulus",
    "MR",
    fmtInt(r.mr),
    "psi",
    SOURCE[r.mrSource],
  ]);
  inputs.push(["Asphalt layer coefficient", "a1", fmtTrim(num(data.a1), 3), "per in", "Entered"]);
  inputs.push(["Base layer coefficient", "a2", fmtTrim(num(data.a2), 3), "per in", "Entered"]);
  inputs.push(["Subbase layer coefficient", "a3", fmtTrim(num(data.a3), 3), "per in", "Entered"]);
  inputs.push(["Base drainage coefficient", "m2", fmtTrim(num(data.m2), 2), "-", "Entered"]);
  inputs.push(["Subbase drainage coefficient", "m3", fmtTrim(num(data.m3), 2), "-", "Entered"]);
  if (data.solveFor === "layered") {
    inputs.push(["Base resilient modulus", "EBS", fmtInt(num(data.ebs)), "psi", "Entered"]);
    inputs.push(["Subbase resilient modulus", "ESB", fmtInt(num(data.esb)), "psi", "Entered"]);
  }
  const mins: [string, string][] = [
    ["Asphalt minimum thickness", data.min1],
    ["Base minimum thickness", data.min2],
    ["Subbase minimum thickness", data.min3],
  ];
  for (const [label, v] of mins) {
    if (num(v) !== null) inputs.push([label, "Dmin", fmtTrim(num(v), 2), "in", "Entered"]);
  }
  table(["Parameter", "Symbol", "Value", "Unit", "Source"], inputs, 2);

  // ---- 3 Structural number ----
  heading("3. Required structural number");
  para("AASHTO 1993 flexible pavement design equation:");
  para("log10(W18) = ZR x So + 9.36 x log10(SN + 1) - 0.20", { mono: true, size: 8.5 });
  para("             + log10[dPSI / (4.2 - 1.5)] / [0.40 + 1094 / (SN + 1)^5.19]", { mono: true, size: 8.5 });
  para("             + 2.32 x log10(MR) - 8.07", { mono: true, size: 8.5 });
  y += 1;
  if (r.sn?.ok && r.snParams && r.w18 !== null) {
    const terms = snTerms(r.sn.sn, r.snParams);
    para(
      `The equation is solved for SN by bisection (${r.sn.iterations} iterations) so that the right-hand side equals log10(W18).`,
    );
    table(
      ["Term at the solved SN", "Expression", "Value"],
      [
        ["Reliability", "ZR x So", fmt(terms.reliability, 4)],
        ["Structural", "9.36 x log10(SN + 1) - 0.20", fmt(terms.structural, 4)],
        ["Serviceability", "log10[dPSI / 2.7] / [0.40 + 1094 / (SN + 1)^5.19]", fmt(terms.serviceability, 4)],
        ["Subgrade", "2.32 x log10(MR) - 8.07", fmt(terms.subgrade, 4)],
        ["Sum (right-hand side)", "", fmt(r.sn.logW18, 4)],
        ["Required log10(W18)", `log10(${fmtInt(r.w18)})`, fmt(Math.log10(r.w18), 4)],
      ],
      2,
    );
    room(10);
    doc.setFont("helvetica", "bold").setFontSize(12).setTextColor(...INK);
    doc.text(`Required structural number, SN = ${fmt(r.sn.sn, 2)}`, M, y + 2);
    y += 8;
  } else {
    para("The structural number could not be calculated from the entered inputs.");
  }

  // ---- 4 Layers ----
  heading("4. Layer thickness design");
  para("Structural number of the pavement: SN = a1 x D1 + a2 x m2 x D2 + a3 x m3 x D3");
  if (r.layered) {
    para(
      "Layered analysis: the design equation is solved again with the modulus of the layer below each interface, which gives the structural number needed above the base (SN1), above the subbase (SN2) and above the subgrade (SN3).",
    );
  }
  const steps = layerSteps(data, r);
  if (steps.length > 0) {
    y += 1;
    for (const s of steps) para(s, { mono: true, size: 8 });
    y += 2;
  }
  const rows: { key: LayerKey; a: number | null; m: number | null }[] = [
    { key: "d1", a: num(data.a1), m: null },
    { key: "d2", a: num(data.a2), m: num(data.m2) },
    { key: "d3", a: num(data.a3), m: num(data.m3) },
  ];
  const layerBody = rows.map((row, i) => {
    const v = r.d[row.key];
    return [
      tEn(LAYER_NAME[row.key]),
      fmtTrim(row.a, 3),
      row.m === null ? "-" : fmtTrim(row.m, 2),
      v === null ? "-" : fmt(v, 2),
      v === null ? "-" : fmtInt(inToMm(v)),
      fmt(r.contributions?.[i] ?? null, 2),
    ];
  });
  layerBody.push([
    "Total",
    "",
    "",
    r.totalIn === null ? "-" : fmt(r.totalIn, 2),
    r.totalIn === null ? "-" : fmtInt(inToMm(r.totalIn)),
    fmt(r.providedSn, 2),
  ]);
  table(["Layer", "a", "m", "Thickness (in)", "Thickness (mm)", "SN"], layerBody);
  if (r.adequate !== null && r.providedSn !== null && r.requiredSn !== null) {
    room(8);
    doc.setFont("helvetica", "bold").setFontSize(10.5);
    if (r.adequate) doc.setTextColor(30, 120, 70);
    else doc.setTextColor(180, 40, 40);
    doc.text(
      `SN provided ${fmt(r.providedSn, 2)} ${r.adequate ? ">=" : "<"} SN required ${fmt(r.requiredSn, 2)} - design is ${r.adequate ? "adequate" : "NOT adequate"}`,
      M,
      y + 1,
    );
    y += 7;
  }
  if (r.issues.length > 0) {
    para("Design notes:");
    for (const issue of r.issues) para(`- ${issueText(tEn, issue)}`);
  }

  // ---- 5 Cross-section ----
  if (r.d.d1 !== null && r.d.d2 !== null && r.d.d3 !== null && r.totalIn !== null && r.totalIn > 0) {
    const layers: { key: LayerKey; v: number }[] = [
      { key: "d1", v: r.d.d1 },
      { key: "d2", v: r.d.d2 },
      { key: "d3", v: r.d.d3 },
    ];
    const DRAW = 62;
    const MIN_H = 9;
    const heights = layers.map((l) => Math.max(MIN_H, (l.v / r.totalIn!) * DRAW));
    const sub = 13;
    const totalH = heights.reduce((s, h) => s + h, 0) + sub;
    room(totalH + 26);
    heading("5. Pavement cross-section");
    const x = M + 8;
    const w = 118;
    const top = y;
    layers.forEach((l, i) => {
      const h = heights[i] ?? MIN_H;
      doc.setFillColor(...FILL[l.key]).setDrawColor(60, 60, 60).setLineWidth(0.2);
      doc.rect(x, y, w, h, "FD");
      const dark = l.key === "d1";
      doc.setFont("helvetica", "bold").setFontSize(9.5);
      if (dark) doc.setTextColor(255, 255, 255);
      else doc.setTextColor(...INK);
      doc.text(tEn(LAYER_NAME[l.key]), x + 4, y + h / 2 + 1.2);
      doc.setFont("helvetica", "normal");
      doc.text(`${fmt(l.v, 2)} in  (${fmtInt(inToMm(l.v))} mm)`, x + w - 4, y + h / 2 + 1.2, { align: "right" });
      y += h;
    });
    doc.setFillColor(...FILL.subgrade).rect(x, y, w, sub, "FD");
    doc.setDrawColor(110, 80, 55).setLineWidth(0.15);
    for (let hx = x + 4; hx < x + w - 2; hx += 5) doc.line(hx, y + sub, Math.min(hx + sub * 0.6, x + w), y + sub - Math.min(sub, (x + w - hx) / 0.6));
    doc.setFont("helvetica", "bold").setFontSize(9.5).setTextColor(255, 255, 255);
    doc.text("Subgrade", x + 4, y + sub / 2 + 1.2);
    if (r.mr !== null) {
      doc.setFont("helvetica", "normal");
      doc.text(`MR = ${fmtInt(r.mr)} psi`, x + w - 4, y + sub / 2 + 1.2, { align: "right" });
    }
    // Total thickness dimension line.
    const dx = x + w + 7;
    doc.setDrawColor(...INK).setLineWidth(0.3);
    doc.line(dx, top, dx, y);
    doc.line(dx - 2, top, dx + 2, top);
    doc.line(dx - 2, y, dx + 2, y);
    doc.setFont("helvetica", "bold").setFontSize(9).setTextColor(...INK);
    doc.text("Total", dx + 4, (top + y) / 2 - 2);
    doc.setFont("helvetica", "normal");
    doc.text(`${fmt(r.totalIn, 2)} in`, dx + 4, (top + y) / 2 + 2);
    doc.text(`${fmtInt(inToMm(r.totalIn))} mm`, dx + 4, (top + y) / 2 + 6);
    y += sub + 5;
    para("Layer heights are drawn in proportion to their thickness (thin layers have a minimum drawn height).", {
      size: 8,
      muted: true,
    });
  }

  // ---- Assumptions ----
  heading("Assumptions and limitations");
  para("- Units: thickness in inches (mm shown for reference), moduli in psi, traffic in 18-kip equivalent single axle loads.");
  para("- The design follows the AASHTO 1993 empirical method for flexible pavements; values marked Entered are the designer's inputs.");
  if (data.mrSource === "cbr") para("- Subgrade MR is estimated with MR (psi) = 1500 x CBR, intended for CBR up to 10.");
  para("- This report is an engineering and educational aid. Results must be reviewed by a qualified engineer before use.");

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i += 1) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(...MUTED);
    doc.text("PaveDesign AI - AASHTO 1993 flexible pavement design", M, PAGE_H - 8);
    doc.text(`Page ${i} of ${pages}`, PAGE_W - M, PAGE_H - 8, { align: "right" });
  }

  const slug = latin(data.name).replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase();
  return { blob: doc.output("blob"), filename: `${slug || "pavement-design"}-report.pdf` };
}
