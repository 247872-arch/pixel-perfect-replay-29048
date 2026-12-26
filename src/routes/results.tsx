import { createFileRoute, Link } from "@tanstack/react-router";
import { Download, Pencil } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ResultsPanel } from "@/components/design/ResultsPanel";
import { Button } from "@/components/ui/button";
import { useDesign } from "@/lib/design-store";
import { deliverFile } from "@/lib/download";
import { useI18n } from "@/lib/i18n";
import { layerSteps } from "@/lib/pavement/steps";

export const Route = createFileRoute("/results")({
  head: () => ({
    meta: [
      { title: "Design Results and Report — PaveDesign AI" },
      {
        name: "description",
        content: "Required structural number, calculation steps, layer thicknesses, pavement cross-section and the PDF design report.",
      },
      { property: "og:title", content: "Design Results and Report — PaveDesign AI" },
      {
        property: "og:description",
        content: "Required structural number, calculation steps, layer thicknesses, pavement cross-section and the PDF design report.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResultsPage,
});

type PdfModule = typeof import("@/lib/report-pdf");

function ResultsPage() {
  const { t } = useI18n();
  const { data, results } = useDesign();
  // Loaded ahead of the click so the download starts straight from the tap (needed on iPhone).
  const [pdf, setPdf] = useState<PdfModule | null>(null);
  useEffect(() => {
    let alive = true;
    void import("@/lib/report-pdf").then((m) => {
      if (alive) setPdf(m);
    });
    return () => {
      alive = false;
    };
  }, []);

  const complete =
    results.requiredSn !== null && results.d.d1 !== null && results.d.d2 !== null && results.d.d3 !== null;
  const steps = layerSteps(data, results);

  const download = () => {
    if (!pdf) return;
    try {
      const { blob, filename } = pdf.buildReportPdf(data, results);
      void deliverFile(blob, filename);
    } catch (e) {
      console.error(e);
      toast.error(t("res.pdfFailed"));
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="min-w-0 text-xl font-semibold tracking-tight">
          {t("res.title")}
          {data.name.trim() && <span className="font-normal text-muted-foreground"> · {data.name}</span>}
        </h1>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/calculator">
              <Pencil className="size-4" />
              {t("res.editInputs")}
            </Link>
          </Button>
          <Button type="button" size="sm" onClick={download} disabled={!complete || !pdf}>
            <Download className="size-4" />
            {t("res.downloadPdf")}
          </Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{complete ? t("res.pdfNote") : t("res.pdfNeeds")}</p>

      <ResultsPanel data={data} r={results} />

      {steps.length > 0 && (
        <section className="panel p-4" data-testid="steps">
          <h2 className="text-sm font-semibold">{t("res.steps")}</h2>
          <ol className="mt-2 space-y-1.5" dir="ltr">
            {steps.map((s, i) => (
              <li key={i} className="num overflow-x-auto rounded-md bg-muted p-2 text-[11px] leading-relaxed whitespace-nowrap">
                {s}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
