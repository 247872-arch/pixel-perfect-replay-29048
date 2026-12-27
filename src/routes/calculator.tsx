import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { errorText, fieldLabel, ResultsPanel } from "@/components/design/ResultsPanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDesign } from "@/lib/design-store";
import { useI18n } from "@/lib/i18n";
import { emptyProject, exampleProject, type FieldKey, type ProjectData } from "@/lib/pavement/model";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/calculator")({
  head: () => ({
    meta: [
      { title: "AASHTO 1993 Calculator — PaveDesign AI" },
      {
        name: "description",
        content: "Enter W18, reliability, serviceability, subgrade modulus and layer coefficients to design a flexible pavement by AASHTO 1993.",
      },
      { property: "og:title", content: "AASHTO 1993 Calculator — PaveDesign AI" },
      {
        property: "og:description",
        content: "Enter W18, reliability, serviceability, subgrade modulus and layer coefficients to design a flexible pavement by AASHTO 1993.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CalculatorPage,
});

function Field({ field, unit, optional, text }: { field: FieldKey; unit?: string; optional?: boolean; text?: boolean }) {
  const { t } = useI18n();
  const { data, results, setText } = useDesign();
  const err = [...results.errors, ...results.layerErrors].find((e) => e.field === field && e.code !== "required");
  const warn = results.warnings.find((w) => w.field === field);
  const id = `f-${field}`;
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs">
        {fieldLabel(t, field)}
        {optional && <span className="font-normal text-muted-foreground"> ({t("f.optional")})</span>}
      </Label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          value={data[field]}
          onChange={(e) => setText(field, e.target.value)}
          inputMode={text ? "text" : "decimal"}
          autoComplete="off"
          maxLength={text ? 120 : 20}
          aria-invalid={err ? true : undefined}
          aria-describedby={err ? `${id}-err` : undefined}
          className={cn("bg-card", !text && "num", err && "border-destructive")}
        />
        {unit && <span className="num w-9 shrink-0 text-xs text-muted-foreground">{unit}</span>}
      </div>
      {err && (
        <p id={`${id}-err`} className="text-xs text-destructive">
          {errorText(t, err)}
        </p>
      )}
      {!err && warn && <p className="text-xs text-warning">{t(`warn.${warn.code}`)}</p>}
    </div>
  );
}

function Seg<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: readonly { value: T; label: string }[];
}) {
  return (
    <div className="inline-flex rounded-md border border-border bg-muted p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded px-2.5 py-1 text-xs font-medium transition-colors",
            value === o.value ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="panel p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        {action}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </section>
  );
}

const ROUNDINGS = ["0", "0.25", "0.5", "1"] as const;
const METHODS: readonly ProjectData["solveFor"][] = ["layered", "d1", "d2", "d3", "none"];

function CalculatorPage() {
  const { t, dir } = useI18n();
  const { data, results, patch, replace } = useDesign();
  const entered = (layer: "d1" | "d2" | "d3") => data.solveFor !== "layered" && data.solveFor !== layer;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight">{t("nav.calculator")} · AASHTO 1993</h1>
            <p className="text-xs text-muted-foreground">{t("design.kept")}</p>
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                replace(exampleProject());
                toast.success(t("design.exampleLoaded"));
              }}
            >
              {t("design.loadExample")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                replace(emptyProject());
                toast(t("design.cleared"));
              }}
            >
              {t("design.clear")}
            </Button>
          </div>
        </div>

        <Section title={t("design.sec.project")}>
          <Field field="name" text optional />
          <Field field="engineer" text optional />
          <Field field="university" text optional />
          <Field field="course" text optional />
          <Field field="location" text optional />
        </Section>

        <Section title={t("design.sec.traffic")}>
          <Field field="w18" unit="ESAL" />
        </Section>

        <Section title={t("design.sec.service")}>
          <Field field="p0" />
          <Field field="pt" />
        </Section>

        <Section
          title={t("design.sec.reliability")}
          action={
            <Seg
              value={data.zrMode}
              onChange={(v) => patch({ zrMode: v })}
              options={[
                { value: "auto", label: t("design.zr.auto") },
                { value: "manual", label: t("design.zr.manual") },
              ]}
            />
          }
        >
          {data.zrMode === "auto" ? <Field field="reliability" unit="%" /> : <Field field="zr" />}
          <Field field="so" />
        </Section>

        <Section
          title={t("design.sec.subgrade")}
          action={
            <Seg
              value={data.mrSource}
              onChange={(v) => patch({ mrSource: v })}
              options={[
                { value: "user", label: t("design.mr.user") },
                { value: "cbr", label: t("design.mr.cbr") },
              ]}
            />
          }
        >
          {data.mrSource === "user" ? (
            <Field field="mr" unit="psi" />
          ) : (
            <div>
              <Field field="cbr" unit="%" />
              <p className="mt-1 text-xs text-muted-foreground">{t("design.mr.note")}</p>
            </div>
          )}
        </Section>

        <Section title={t("design.sec.coeff")}>
          <Field field="a1" />
          <Field field="a2" />
          <Field field="a3" />
          <Field field="m2" />
          <Field field="m3" />
        </Section>

        <Section title={t("design.sec.method")}>
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="f-method" className="text-xs">
              {t("design.sec.method")}
            </Label>
            <Select
              dir={dir}
              value={data.solveFor}
              onValueChange={(v) => {
                const next = METHODS.find((m) => m === v);
                if (next) patch({ solveFor: next });
              }}
            >
              <SelectTrigger id="f-method" className="bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {METHODS.map((m) => (
                  <SelectItem key={m} value={m}>
                    {t(`design.method.${m}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {data.solveFor === "layered" && (
            <>
              <Field field="ebs" unit="psi" />
              <Field field="esb" unit="psi" />
            </>
          )}
          {entered("d1") && <Field field="d1" unit="in" />}
          {entered("d2") && <Field field="d2" unit="in" />}
          {entered("d3") && <Field field="d3" unit="in" />}
          {data.solveFor !== "none" && (
            <div className="space-y-1">
              <Label htmlFor="f-rounding" className="text-xs">
                {t("design.rounding")}
              </Label>
              <Select dir={dir} value={data.rounding} onValueChange={(v) => patch({ rounding: v })}>
                <SelectTrigger id="f-rounding" className="bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROUNDINGS.map((v) => (
                    <SelectItem key={v} value={v}>
                      {v === "0" ? t("design.rounding.none") : <span className="num">{v} in</span>}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </Section>

        <Section title={t("design.sec.limits")}>
          <Field field="min1" unit="in" optional />
          <Field field="min2" unit="in" optional />
          <Field field="min3" unit="in" optional />
        </Section>
      </div>

      <aside className="min-w-0 space-y-3 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto">
        <h2 className="text-xl font-semibold tracking-tight">{t("res.title")}</h2>
        <ResultsPanel data={data} r={results} />
        <Button asChild className="w-full">
          <Link to="/results">{t("design.viewResults")}</Link>
        </Button>
      </aside>
    </div>
  );
}
