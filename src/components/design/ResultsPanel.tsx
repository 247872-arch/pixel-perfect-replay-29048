import { CheckCircle2, CircleAlert, TriangleAlert } from "lucide-react";

import { CrossSection } from "@/components/design/CrossSection";
import { fmt, fmtInt, fmtTrim, inToMm } from "@/lib/format";
import { useI18n, type Translate } from "@/lib/i18n";
import { DICT, type DictKey } from "@/lib/i18n-dict";
import { snTerms, type LayerKey } from "@/lib/pavement/aashto";
import {
  num,
  type FieldError,
  type FieldKey,
  type LayerIssue,
  type ProjectData,
  type Results,
  type ValueSource,
} from "@/lib/pavement/model";
import { cn } from "@/lib/utils";

export const LAYER_NAME: Record<LayerKey, DictKey> = {
  d1: "layer.asphalt",
  d2: "layer.base",
  d3: "layer.subbase",
};

export function fieldLabel(t: Translate, field: FieldKey): string {
  const key = `f.${field}`;
  return key in DICT ? t(key as DictKey) : field;
}

export function errorText(t: Translate, e: FieldError): string {
  if (e.code === "range") {
    if (e.min !== undefined && e.max !== undefined) return t("err.range", { min: e.min, max: e.max });
    if (e.min !== undefined) return t("err.min", { min: e.min });
    return t("err.max", { max: e.max ?? 0 });
  }
  return t(`err.${e.code}`);
}

export function issueText(t: Translate, i: LayerIssue): string {
  switch (i.code) {
    case "negative":
      return t("issue.negative", { layer: t(LAYER_NAME[i.layer]) });
    case "raised_to_min":
      return t("issue.raised_to_min", {
        layer: t(LAYER_NAME[i.layer]),
        min: fmtTrim(i.min, 2),
        needed: fmtTrim(i.needed, 2),
      });
    case "exceeds_max":
      return t("issue.exceeds_max", { layer: t(LAYER_NAME[i.layer]), max: fmtTrim(i.max, 2), value: fmtTrim(i.value, 2) });
    case "below_min":
      return t("issue.below_min", { layer: t(LAYER_NAME[i.layer]), min: fmtTrim(i.min, 2), value: fmtTrim(i.value, 2) });
    case "above_max":
      return t("issue.above_max", { layer: t(LAYER_NAME[i.layer]), max: fmtTrim(i.max, 2), value: fmtTrim(i.value, 2) });
    case "layered_unsolvable":
      return t("issue.layered_unsolvable");
    case "inadequate":
      return t("issue.inadequate", {
        deficit: fmt(i.deficit, 2),
        d1: fmt(i.extra.d1, 2),
        d2: fmt(i.extra.d2, 2),
        d3: fmt(i.extra.d3, 2),
      });
  }
}

function SourceTag({ source }: { source: ValueSource }) {
  const { t } = useI18n();
  return (
    <span
      className={cn(
        "rounded px-1.5 py-0.5 text-[10px] font-medium",
        source === "user" && "bg-muted text-muted-foreground",
        source === "calculated" && "bg-info-soft text-info",
        source === "estimated" && "bg-warning-soft text-warning",
      )}
    >
      {t(`res.src.${source}`)}
    </span>
  );
}

function Missing({ title, errors }: { title: string; errors: FieldError[] }) {
  const { t } = useI18n();
  const required = errors.filter((e) => e.code === "required");
  const wrong = errors.filter((e) => e.code !== "required");
  if (errors.length === 0) return null;
  return (
    <div className="space-y-2 text-sm">
      {required.length > 0 && (
        <div>
          <p className="text-muted-foreground">{title}</p>
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {required.map((e) => (
              <li key={e.field} className="rounded bg-muted px-2 py-0.5 text-xs">
                {fieldLabel(t, e.field)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {wrong.length > 0 && (
        <div>
          <p className="text-destructive">{t("res.fix")}</p>
          <ul className="mt-1 list-disc space-y-0.5 ps-5 text-xs">
            {wrong.map((e) => (
              <li key={`${e.field}-${e.code}`}>
                {fieldLabel(t, e.field)}: {errorText(t, e)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, tag }: { label: React.ReactNode; value: string; tag?: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-1.5 text-sm">
      <span className="flex min-w-0 flex-wrap items-center gap-1.5 text-muted-foreground">
        {label}
        {tag}
      </span>
      <span className="num shrink-0 font-medium">{value}</span>
    </div>
  );
}

export function ResultsPanel({ data, r }: { data: ProjectData; r: Results }) {
  const { t } = useI18n();
  const terms = r.sn?.ok && r.snParams ? snTerms(r.sn.sn, r.snParams) : null;
  const d = r.d;
  const complete = d.d1 !== null && d.d2 !== null && d.d3 !== null;
  const layerRows: { key: LayerKey; a: number | null; m: number | null }[] = [
    { key: "d1", a: num(data.a1), m: null },
    { key: "d2", a: num(data.a2), m: num(data.m2) },
    { key: "d3", a: num(data.a3), m: num(data.m3) },
  ];
  const scale = Math.max(r.providedSn ?? 0, r.requiredSn ?? 0);

  return (
    <div className="space-y-4" data-testid="results">
      <section className="panel p-4">
        <h2 className="text-sm font-semibold">{t("res.requiredSn")}</h2>
        {r.requiredSn !== null ? (
          <p className="num mt-1 text-4xl font-semibold tracking-tight" data-testid="required-sn">
            {fmt(r.requiredSn, 2)}
          </p>
        ) : (
          <p className="num mt-1 text-4xl font-semibold text-muted-foreground" data-testid="required-sn">
            —
          </p>
        )}
        {r.sn && !r.sn.ok && (
          <p className="mt-2 flex items-start gap-2 rounded-md bg-warning-soft p-2 text-sm text-warning">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            {t(r.sn.reason === "below_range" ? "res.belowRange" : "res.aboveRange")}
          </p>
        )}
        <div className="mt-2">
          <Missing title={t("res.missing")} errors={r.errors} />
        </div>
        <div className="mt-2 divide-y divide-border">
          <Row label={<span className="num">W18</span>} value={fmtInt(r.w18)} tag={<SourceTag source={r.w18Source} />} />
          <Row label={<span className="num">ΔPSI = p0 − pt</span>} value={fmt(r.dpsi, 2)} tag={<SourceTag source="calculated" />} />
          <Row label={<span className="num">ZR</span>} value={fmt(r.zr, 3)} tag={<SourceTag source={r.zrSource} />} />
          <Row label={<span className="num">So</span>} value={fmtTrim(num(data.so), 3)} tag={<SourceTag source="user" />} />
          <Row label={<span className="num">MR (psi)</span>} value={fmtInt(r.mr)} tag={<SourceTag source={r.mrSource} />} />
        </div>
        {r.warnings.length > 0 && (
          <ul className="mt-2 space-y-1">
            {r.warnings.map((w) => (
              <li key={w.code} className="flex items-start gap-2 text-xs text-warning">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                {t(`warn.${w.code}`)}
              </li>
            ))}
          </ul>
        )}
      </section>

      {terms && r.sn?.ok && r.w18 !== null && (
        <section className="panel p-4">
          <h2 className="text-sm font-semibold">{t("res.equation")}</h2>
          <p className="num mt-2 overflow-x-auto rounded-md bg-muted p-2 text-[11px] leading-relaxed whitespace-nowrap">
            log10(W18) = ZR·So + 9.36·log10(SN+1) − 0.20 + log10[ΔPSI/(4.2−1.5)] / [0.40 + 1094/(SN+1)^5.19] +
            2.32·log10(MR) − 8.07
          </p>
          <div className="mt-2 divide-y divide-border">
            <Row label={<>{t("res.term.reliability")} <span className="num">ZR·So</span></>} value={fmt(terms.reliability, 4)} />
            <Row label={<>{t("res.term.structural")} <span className="num">9.36·log10(SN+1) − 0.20</span></>} value={fmt(terms.structural, 4)} />
            <Row label={t("res.term.serviceability")} value={fmt(terms.serviceability, 4)} />
            <Row label={<>{t("res.term.subgrade")} <span className="num">2.32·log10(MR) − 8.07</span></>} value={fmt(terms.subgrade, 4)} />
            <Row label={t("res.term.sum")} value={fmt(r.sn.logW18, 4)} />
            <Row label={t("res.term.target")} value={fmt(Math.log10(r.w18), 4)} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{t("res.iterations", { n: r.sn.iterations })}</p>
        </section>
      )}

      <section className="panel p-4">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <h2 className="text-sm font-semibold">{t("res.layers")}</h2>
          {r.adequate !== null && (
            <span
              data-testid="adequacy"
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium",
                r.adequate ? "bg-success-soft text-success" : "bg-danger-soft text-destructive",
              )}
            >
              {r.adequate ? <CheckCircle2 className="size-3.5" /> : <CircleAlert className="size-3.5" />}
              {t(r.adequate ? "status.adequate" : "status.inadequate")}
            </span>
          )}
        </div>
        <div className="mt-2">
          <Missing title={t("res.layersMissing")} errors={r.layerErrors} />
        </div>

        {r.layered && (
          <div className="mt-3 rounded-md bg-muted p-3">
            <p className="text-xs font-medium text-muted-foreground">{t("res.snAbove")}</p>
            <div className="mt-1 grid grid-cols-3 gap-2 text-center">
              {(
                [
                  ["res.snAbove.base", r.layered.sn1, "SN1"],
                  ["res.snAbove.subbase", r.layered.sn2, "SN2"],
                  ["res.snAbove.subgrade", r.layered.sn3, "SN3"],
                ] as const
              ).map(([k, v, s]) => (
                <div key={k}>
                  <p className="num text-lg font-semibold">{fmt(v, 2)}</p>
                  <p className="text-[11px] text-muted-foreground">
                    <span className="num">{s}</span> · {t(k)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th className="py-1.5 text-start font-medium">{t("res.layer")}</th>
                <th className="num px-2 py-1.5 text-end font-medium">a</th>
                <th className="num px-2 py-1.5 text-end font-medium">m</th>
                <th className="px-2 py-1.5 text-end font-medium">{t("res.thickness")}</th>
                <th className="num py-1.5 text-end font-medium">{t("res.contribution")}</th>
              </tr>
            </thead>
            <tbody>
              {layerRows.map((row, i) => {
                const v = d[row.key];
                return (
                  <tr key={row.key} className="border-b border-border last:border-0">
                    <td className="py-2">{t(LAYER_NAME[row.key])}</td>
                    <td className="num px-2 py-2 text-end">{fmtTrim(row.a, 3)}</td>
                    <td className="num px-2 py-2 text-end">{row.key === "d1" ? "" : fmtTrim(row.m, 2)}</td>
                    <td className="num px-2 py-2 text-end" data-testid={`result-${row.key}`}>
                      {v === null ? "—" : `${fmtTrim(v, 2)} in`}
                      {v !== null && <span className="block text-[11px] text-muted-foreground">{fmtInt(inToMm(v))} mm</span>}
                    </td>
                    <td className="num py-2 text-end">{fmt(r.contributions?.[i] ?? null, 2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-2 divide-y divide-border border-t border-border">
          <Row label={t("res.providedSn")} value={fmt(r.providedSn, 2)} />
          <Row label={t("res.requiredSn")} value={fmt(r.requiredSn, 2)} />
        </div>

        {r.contributions && scale > 0 && (
          <div className="mt-2" dir="ltr" aria-hidden="true">
            <div className="relative flex h-3 overflow-hidden rounded-full bg-muted">
              <div className="bg-layer-asphalt" style={{ width: `${(r.contributions[0] / scale) * 100}%` }} />
              <div className="bg-layer-base" style={{ width: `${(r.contributions[1] / scale) * 100}%` }} />
              <div className="bg-layer-subbase" style={{ width: `${(r.contributions[2] / scale) * 100}%` }} />
              {r.requiredSn !== null && (
                <div
                  className="absolute inset-y-0 w-0.5 bg-destructive"
                  style={{ left: `calc(${(r.requiredSn / scale) * 100}% - 2px)` }}
                />
              )}
            </div>
          </div>
        )}

        {r.issues.length > 0 && (
          <div className="mt-3">
            <p className="text-xs font-medium text-muted-foreground">{t("res.notes")}</p>
            <ul className="mt-1 space-y-1.5" data-testid="issues">
              {r.issues.map((issue, i) => (
                <li
                  key={i}
                  className={cn(
                    "flex items-start gap-2 rounded-md p-2 text-xs",
                    issue.code === "inadequate" || issue.code === "exceeds_max" || issue.code === "layered_unsolvable"
                      ? "bg-danger-soft text-destructive"
                      : "bg-warning-soft text-warning",
                  )}
                >
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                  {issueText(t, issue)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {complete && d.d1 !== null && d.d2 !== null && d.d3 !== null && (
        <section className="panel p-4">
          <h2 className="mb-3 text-sm font-semibold">{t("res.section")}</h2>
          <CrossSection d1={d.d1} d2={d.d2} d3={d.d3} mr={r.mr} />
        </section>
      )}
    </div>
  );
}
