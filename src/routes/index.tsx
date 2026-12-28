import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Calculator, FileText, ScanSearch } from "lucide-react";

import { CrossSection } from "@/components/design/CrossSection";
import { useDesign } from "@/lib/design-store";
import { fmt, fmtTrim } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "PaveDesign AI — Flexible Pavement Design (AASHTO 1993)" },
      {
        name: "description",
        content: "Dashboard for AASHTO 1993 flexible pavement design: structural number, layer thicknesses, cross-section and PDF report.",
      },
      { property: "og:title", content: "PaveDesign AI — Flexible Pavement Design (AASHTO 1993)" },
      {
        property: "og:description",
        content: "Dashboard for AASHTO 1993 flexible pavement design: structural number, layer thicknesses, cross-section and PDF report.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

function Stat({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <div className="rounded-md bg-muted p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="num mt-0.5 text-xl font-semibold" data-testid={testId}>
        {value}
      </p>
    </div>
  );
}

function Dashboard() {
  const { t } = useI18n();
  const { data, results: r } = useDesign();
  const complete = r.d.d1 !== null && r.d.d2 !== null && r.d.d3 !== null;
  const started = r.requiredSn !== null || complete;
  const inches = (v: number | null) => (v === null ? "—" : `${fmtTrim(v, 2)} in`);
  const cards = [
    { to: "/calculator", icon: Calculator, title: t("nav.calculator"), body: t("home.calcBody") },
    { to: "/results", icon: FileText, title: t("nav.results"), body: t("home.resultsBody") },
    { to: "/analyzer", icon: ScanSearch, title: t("home.analyzerTitle"), body: t("home.analyzerBody") },
  ] as const;

  return (
    <div className="space-y-6">
      <section className="panel blueprint p-5 md:p-8">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{t("landing.title")}</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground md:text-base">{t("home.subtitle")}</p>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <Link
            key={c.to}
            to={c.to}
            className="panel grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 p-4 transition-colors hover:border-primary"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <c.icon className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block font-semibold">{c.title}</span>
              <span className="block text-sm text-muted-foreground">{c.body}</span>
            </span>
            <ArrowRight className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
          </Link>
        ))}
      </div>

      <section className="panel p-4 md:p-5">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <h2 className="min-w-0 truncate font-semibold">
            {t("home.current")}
            {data.name.trim() && <span className="font-normal text-muted-foreground"> · {data.name}</span>}
          </h2>
          {r.adequate !== null && (
            <span
              className={cn(
                "rounded-full px-2.5 py-1 text-xs font-medium",
                r.adequate ? "bg-success-soft text-success" : "bg-danger-soft text-destructive",
              )}
            >
              {t(r.adequate ? "status.adequate" : "status.inadequate")}
            </span>
          )}
        </div>
        {!started ? (
          <p className="mt-3 text-sm text-muted-foreground">{t("home.noDesign")}</p>
        ) : (
          <div className="mt-3 grid gap-4 lg:grid-cols-2">
            <div className="grid grid-cols-2 gap-2 self-start">
              <Stat label={t("res.requiredSn")} value={fmt(r.requiredSn, 2)} testId="home-sn" />
              <Stat label={t("res.providedSn")} value={fmt(r.providedSn, 2)} />
              <Stat label={t("layer.asphalt")} value={inches(r.d.d1)} />
              <Stat label={t("layer.base")} value={inches(r.d.d2)} />
              <Stat label={t("layer.subbase")} value={inches(r.d.d3)} />
              <Stat label={t("section.total")} value={inches(r.totalIn)} />
            </div>
            {complete && r.d.d1 !== null && r.d.d2 !== null && r.d.d3 !== null && (
              <CrossSection d1={r.d.d1} d2={r.d.d2} d3={r.d.d3} mr={r.mr} />
            )}
          </div>
        )}
      </section>

      <p className="text-xs text-muted-foreground">{t("landing.disclaimer")}</p>
    </div>
  );
}
