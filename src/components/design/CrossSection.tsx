import { fmtInt, fmtTrim, inToMm } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Props = {
  d1: number;
  d2: number;
  d3: number;
  /** Subgrade resilient modulus in psi, shown on the subgrade when known. */
  mr?: number | null;
  className?: string;
};

const DRAW_HEIGHT = 250;
const MIN_ROW = 38;

/** Pavement cross-section drawn to scale (thin layers get a minimum height so labels stay readable). */
export function CrossSection({ d1, d2, d3, mr, className }: Props) {
  const { t } = useI18n();
  const total = d1 + d2 + d3;
  const layers = [
    { key: "d1", name: t("layer.asphalt"), value: d1, bg: "bg-layer-asphalt", fg: "text-layer-asphalt-foreground" },
    { key: "d2", name: t("layer.base"), value: d2, bg: "bg-layer-base", fg: "text-layer-base-foreground" },
    { key: "d3", name: t("layer.subbase"), value: d3, bg: "bg-layer-subbase", fg: "text-layer-subbase-foreground" },
  ];

  return (
    <figure className={cn("w-full", className)} data-testid="cross-section">
      <div className="overflow-hidden rounded-md border border-border">
        <div className="relative h-2.5 bg-layer-asphalt">
          <div className="absolute inset-x-6 top-1/2 h-0.5 -translate-y-1/2 border-t-2 border-dashed border-brand" />
        </div>
        {layers.map((l) => (
          <div
            key={l.key}
            data-testid={`section-${l.key}`}
            className={cn(
              "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-black/15 px-3",
              l.bg,
              l.fg,
            )}
            style={{ height: total > 0 ? Math.max(MIN_ROW, (l.value / total) * DRAW_HEIGHT) : MIN_ROW }}
          >
            <span className="min-w-0 truncate text-sm font-medium">{l.name}</span>
            <span className="num shrink-0 text-sm font-semibold">
              {fmtTrim(l.value, 2)} in <span className="font-normal opacity-80">· {fmtInt(inToMm(l.value))} mm</span>
            </span>
          </div>
        ))}
        <div
          className="grid h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-black/20 bg-layer-subgrade px-3 text-layer-subgrade-foreground"
          style={{
            backgroundImage:
              "repeating-linear-gradient(135deg, transparent 0 9px, color-mix(in oklab, black 14%, transparent) 9px 10px)",
          }}
        >
          <span className="min-w-0 truncate text-sm font-medium">{t("layer.subgrade")}</span>
          {mr != null && (
            <span className="num shrink-0 text-xs">
              M<sub>R</sub> = {fmtInt(mr)} psi
            </span>
          )}
        </div>
      </div>
      <figcaption className="mt-2 flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span>{t("section.total")}</span>
        <span className="num font-semibold text-foreground">
          {fmtTrim(total, 2)} in · {fmtInt(inToMm(total))} mm
        </span>
      </figcaption>
    </figure>
  );
}
