import { useMutation } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { FileText, Loader2, ScanSearch, Upload, X } from "lucide-react";
import { useRef, useState, type DragEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { analyzeReportText } from "@/lib/analyzer.functions";
import {
  analyzeReport,
  type Analysis,
  type Check,
  type ComparisonKey,
  type DerivedKey,
  type ExtractedValue,
} from "@/lib/analyzer/compare";
import { ACCEPTED_EXTENSIONS, extractText, type Extraction } from "@/lib/analyzer/extract";
import { MAX_TEXT_CHARS, type AiReport, type AnalyzeFailure, type AnalyzeInput, type ParamKey } from "@/lib/analyzer/types";
import { fmtInt, fmtTrim } from "@/lib/format";
import { useI18n, type Translate } from "@/lib/i18n";
import type { DictKey } from "@/lib/i18n-dict";
import { cn } from "@/lib/utils";

const TITLE = "AI Report Analyzer — PaveDesign AI";
const DESCRIPTION =
  "Upload a PDF or Excel pavement design report: its values are read, recalculated with AASHTO 1993 and reviewed for missing inputs and errors.";

export const Route = createFileRoute("/analyzer")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AnalyzerPage,
});

const PARAM_LABEL: Record<ParamKey, DictKey> = {
  w18: "f.w18",
  reliability: "f.reliability",
  zr: "f.zr",
  so: "f.so",
  p0: "f.p0",
  pt: "f.pt",
  dpsi: "an.p.dpsi",
  cbr: "f.cbr",
  mr: "f.mr",
  a1: "f.a1",
  a2: "f.a2",
  a3: "f.a3",
  m2: "f.m2",
  m3: "f.m3",
  sn: "an.p.sn",
  snProvided: "an.p.snProvided",
  d1: "f.d1",
  d2: "f.d2",
  d3: "f.d3",
};
const DERIVED_LABEL: Record<DerivedKey, DictKey> = {
  dpsi: "an.p.dpsi",
  zr: "f.zr",
  mr: "an.d.mr",
  requiredSn: "an.d.requiredSn",
  providedSn: "an.d.providedSn",
};
const COMPARE_LABEL: Record<ComparisonKey, DictKey> = {
  sn: "an.p.sn",
  snProvided: "an.p.snProvided",
  zr: "f.zr",
  mr: "f.mr",
  dpsi: "an.p.dpsi",
};

function num(key: string, v: number | null): string {
  if (v === null) return "—";
  return key === "w18" ? fmtInt(v) : fmtTrim(v, 3);
}
function unitText(unit: string): string {
  if (unit === "none") return "";
  return unit === "percent" ? "%" : unit;
}
function appUnit(key: ParamKey): string {
  if (key === "d1" || key === "d2" || key === "d3") return "in";
  if (key === "mr") return "psi";
  return key === "reliability" ? "%" : "";
}
function checkText(c: Check, t: Translate): string {
  const key: DictKey = `an.chk.${c.code}`;
  return "key" in c ? t(key, { name: t(PARAM_LABEL[c.key]) }) : t(key);
}

type Outcome = { ok: true; report: AiReport; analysis: Analysis } | { ok: false; reason: AnalyzeFailure };

const SEVERITY_STYLE = {
  error: "bg-danger-soft text-destructive",
  warning: "bg-warning-soft text-warning",
  info: "bg-info-soft text-info",
} as const;

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="panel p-4 md:p-5">
      <h2 className="font-semibold">{title}</h2>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Pill({ className, children }: { className: string; children: ReactNode }) {
  return <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-medium", className)}>{children}</span>;
}

function ValueRow({ v }: { v: ExtractedValue }) {
  const { t } = useI18n();
  return (
    <li className="py-3" data-testid={`value-${v.key}`}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3">
        <span className="min-w-0 text-sm">{t(PARAM_LABEL[v.key])}</span>
        <span className="num font-semibold" dir="ltr">
          {num(v.key, v.value)} {unitText(v.unit)}
        </span>
      </div>
      {v.converted && v.normalized !== null && (
        <p className="mt-0.5 text-xs text-info">
          {t("an.converted", { value: `${num(v.key, v.normalized)} ${appUnit(v.key)}` })}
        </p>
      )}
      <p className="mt-1 break-words text-xs text-muted-foreground" dir="auto">
        {v.location && <span className="font-medium">{v.location} · </span>}“{v.quote}”
      </p>
      {!v.verified && <p className="mt-1 text-xs text-warning">{t("an.unverified")}</p>}
    </li>
  );
}

function Report({ report, analysis }: { report: AiReport; analysis: Analysis }) {
  const { t } = useI18n();
  const names = (keys: readonly ParamKey[]) => keys.map((k) => t(PARAM_LABEL[k])).join(" · ");
  const a = analysis.adequacy;
  const noFindings = analysis.checks.length === 0 && report.findings.length === 0;

  return (
    <div className="space-y-4" data-testid="analysis-report">
      <Section title={t("an.report")}>
        <p className="text-xs text-muted-foreground">
          {t("an.docType")}: <span dir="auto">{report.documentType}</span>
        </p>
        <p className="mt-2 text-sm" dir="auto">
          {report.summary}
        </p>
        {!report.isPavementReport && (
          <p className="mt-3 rounded-md bg-warning-soft p-3 text-sm text-warning">{t("an.notPavement")}</p>
        )}
        <p
          data-testid="adequacy"
          className={cn(
            "mt-3 rounded-md p-3 text-sm",
            a === null ? "bg-muted text-muted-foreground" : a.adequate ? "bg-success-soft text-success" : "bg-danger-soft text-destructive",
          )}
        >
          {a === null
            ? t("an.adequacyUnknown")
            : t(a.adequate ? "an.adequate" : "an.inadequate", {
                provided: fmtTrim(a.provided, 2),
                required: fmtTrim(a.required, 2),
                source: t(a.requiredFrom === "calculated" ? "an.src.calculated" : "an.src.reported"),
              })}
        </p>
      </Section>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Section title={t("an.sec.values")} hint={t("an.sec.valuesHint")}>
          {analysis.values.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("an.noValues")}</p>
          ) : (
            <ul className="divide-y divide-border">
              {analysis.values.map((v) => (
                <ValueRow key={v.key} v={v} />
              ))}
            </ul>
          )}
        </Section>

        <div className="space-y-4">
          <Section title={t("an.sec.missing")}>
            {analysis.missing.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("an.missingNone")}</p>
            ) : (
              <ul className="flex flex-wrap gap-1.5" data-testid="missing-list">
                {analysis.missing.map((k) => (
                  <li key={k} className="rounded-md bg-muted px-2 py-1 text-xs">
                    {t(PARAM_LABEL[k])}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title={t("an.sec.derived")} hint={t("an.sec.derivedHint")}>
            <ul className="divide-y divide-border">
              {analysis.derived.map((d) => (
                <li key={d.key} className="py-2.5" data-testid={`derived-${d.key}`}>
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3">
                    <span className="min-w-0 text-sm">{t(DERIVED_LABEL[d.key])}</span>
                    <span className="flex items-baseline gap-2">
                      <span className="num font-semibold" dir="ltr">
                        {num(d.key, d.value)}
                        {d.value !== null && d.key === "mr" ? " psi" : ""}
                      </span>
                      {d.value !== null && (
                        <Pill className={d.source === "estimated" ? "bg-warning-soft text-warning" : "bg-info-soft text-info"}>
                          {t(d.source === "estimated" ? "res.src.estimated" : "res.src.calculated")}
                        </Pill>
                      )}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {d.value !== null
                      ? t("an.from", { list: names(d.from) })
                      : d.missing.length > 0
                        ? t("an.cannot", { list: names(d.missing) })
                        : t("an.cannotInvalid")}
                  </p>
                </li>
              ))}
            </ul>
          </Section>
        </div>
      </div>

      <Section title={t("an.sec.compare")}>
        {analysis.comparisons.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("an.noCompare")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {analysis.comparisons.map((c) => (
              <li key={c.key} className="py-2.5" data-testid={`compare-${c.key}`}>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                  <span className="min-w-0 text-sm font-medium">{t(COMPARE_LABEL[c.key])}</span>
                  <Pill
                    className={
                      c.status === "match"
                        ? "bg-success-soft text-success"
                        : c.estimate
                          ? "bg-warning-soft text-warning"
                          : "bg-danger-soft text-destructive"
                    }
                  >
                    {t(c.status === "match" ? "an.match" : "an.differs")}
                  </Pill>
                </div>
                <dl className="mt-1.5 grid grid-cols-3 gap-2 text-xs">
                  {(
                    [
                      ["an.reported", c.reported],
                      ["an.calculated", c.calculated],
                      ["an.diff", c.diff],
                    ] as const
                  ).map(([label, value]) => (
                    <div key={label} className="rounded-md bg-muted p-2">
                      <dt className="text-muted-foreground">{t(label)}</dt>
                      <dd className="num mt-0.5 text-sm font-semibold" dir="ltr">
                        {label === "an.diff" && value > 0 ? "+" : ""}
                        {num(c.key, value)}
                      </dd>
                    </div>
                  ))}
                </dl>
                {c.estimate && <p className="mt-1 text-xs text-muted-foreground">{t("an.estimateNote")}</p>}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={t("an.sec.findings")}>
        {noFindings ? (
          <p className="text-sm text-muted-foreground">{t("an.findingsNone")}</p>
        ) : (
          <ul className="space-y-3" data-testid="findings">
            {analysis.checks.map((c, i) => (
              <li key={`c${i}`} className="rounded-md border border-border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Pill className={SEVERITY_STYLE[c.severity]}>{t(`an.sev.${c.severity}`)}</Pill>
                  <span className="text-xs text-muted-foreground">{t("an.byApp")}</span>
                </div>
                <p className="mt-1.5 text-sm">{checkText(c, t)}</p>
              </li>
            ))}
            {report.findings.map((f, i) => (
              <li key={`f${i}`} className="rounded-md border border-border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Pill className={SEVERITY_STYLE[f.severity]}>{t(`an.sev.${f.severity}`)}</Pill>
                  <span className="text-xs text-muted-foreground">{t("an.byAi")}</span>
                </div>
                <p className="mt-1.5 text-sm font-medium" dir="auto">
                  {f.title}
                </p>
                <p className="mt-0.5 text-sm text-muted-foreground" dir="auto">
                  {f.detail}
                </p>
                {f.evidence.trim() !== "" && (
                  <p className="mt-1.5 break-words border-s-2 border-border ps-2 text-xs text-muted-foreground" dir="auto">
                    “{f.evidence}”
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>

      {report.recommendations.length > 0 && (
        <Section title={t("an.sec.recs")}>
          <ol className="list-decimal space-y-1.5 ps-5 text-sm">
            {report.recommendations.map((r, i) => (
              <li key={i} dir="auto">
                {r}
              </li>
            ))}
          </ol>
        </Section>
      )}

      <p className="text-xs text-muted-foreground">{t("an.disclaimer")}</p>
    </div>
  );
}

function AnalyzerPage() {
  const { t, lang } = useI18n();
  const analyze = useServerFn(analyzeReportText);
  const [file, setFile] = useState<File | null>(null);
  const [extraction, setExtraction] = useState<Extraction | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const pickId = useRef(0);

  const mutation = useMutation({
    mutationFn: (input: AnalyzeInput) => analyze({ data: input }),
    onSuccess: (res, input) => {
      if (input.fileName !== file?.name.slice(0, 200)) return;
      setOutcome(res.ok ? { ok: true, report: res.report, analysis: analyzeReport(res.report, input.text) } : res);
    },
    onError: (e) => {
      console.error(e);
      setOutcome({ ok: false, reason: "failed" });
    },
  });

  const pick = async (next: File | undefined) => {
    if (!next || mutation.isPending) return;
    pickId.current += 1;
    const id = pickId.current;
    setFile(next);
    setExtraction(null);
    setOutcome(null);
    const result = await extractText(next);
    if (pickId.current === id) setExtraction(result);
  };

  const clear = () => {
    pickId.current += 1;
    setFile(null);
    setExtraction(null);
    setOutcome(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void pick(e.dataTransfer.files[0]);
  };

  const ready = extraction?.ok === true;
  const run = () => {
    if (!file || !extraction?.ok) return;
    setOutcome(null);
    mutation.mutate({ text: extraction.text, fileName: file.name.slice(0, 200), lang });
  };

  return (
    <div className="space-y-4">
      <section className="panel blueprint p-5 md:p-8">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight md:text-3xl">
          <ScanSearch className="size-6 shrink-0 text-primary" />
          {t("an.title")}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground md:text-base">{t("an.subtitle")}</p>
      </section>

      <section className="panel p-4 md:p-5">
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          data-testid="dropzone"
          className={cn(
            "flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border-2 border-dashed px-4 py-8 text-center transition-colors focus-within:border-primary hover:border-primary",
            dragging ? "border-primary bg-info-soft" : "border-border bg-muted/40",
          )}
        >
          <Upload className="size-8 text-primary" />
          <span className="font-medium">{t("an.dropTitle")}</span>
          <span className="text-sm text-muted-foreground">{t("an.dropOr")}</span>
          <span className="text-xs text-muted-foreground">{t("an.dropHint")}</span>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPTED_EXTENSIONS.join(",")}
            aria-label={t("an.fileInput")}
            className="sr-only"
            onChange={(e) => void pick(e.target.files?.[0])}
          />
        </label>

        {file && (
          <div className="mt-3 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-md bg-muted p-3">
            <FileText className="size-5 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium" dir="auto" data-testid="file-name">
                {file.name}
              </p>
              <p className="text-xs text-muted-foreground" data-testid="file-status">
                {extraction === null
                  ? t("an.reading")
                  : extraction.ok
                    ? t(extraction.kind === "pdf" ? "an.readPdf" : "an.readSheet", {
                        parts: extraction.parts,
                        chars: fmtInt(extraction.totalChars),
                      })
                    : ""}
              </p>
            </div>
            <Button variant="ghost" size="icon" onClick={clear} disabled={mutation.isPending} aria-label={t("an.remove")}>
              <X className="size-4" />
            </Button>
          </div>
        )}
        {extraction?.ok === false && (
          <p className="mt-3 rounded-md bg-danger-soft p-3 text-sm text-destructive" role="alert">
            {t(`an.err.${extraction.error}`)}
          </p>
        )}
        {extraction?.ok && extraction.truncated && (
          <p className="mt-3 rounded-md bg-warning-soft p-3 text-sm text-warning">
            {t("an.truncated", { limit: fmtInt(MAX_TEXT_CHARS) })}
          </p>
        )}

        <Button className="mt-4 w-full sm:w-auto" size="lg" onClick={run} disabled={!ready || mutation.isPending}>
          {mutation.isPending ? <Loader2 className="size-4 animate-spin" /> : <ScanSearch className="size-4" />}
          {t("an.analyze")}
        </Button>
        {mutation.isPending && (
          <p className="mt-2 text-sm text-muted-foreground" role="status">
            {t("an.analyzing")}
          </p>
        )}
        {outcome?.ok === false && (
          <p className="mt-3 rounded-md bg-danger-soft p-3 text-sm text-destructive" role="alert">
            {t(`an.fail.${outcome.reason}`)}
          </p>
        )}
      </section>

      {outcome?.ok && <Report report={outcome.report} analysis={outcome.analysis} />}
    </div>
  );
}
