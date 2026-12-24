import { Languages } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("size-8 shrink-0", className)} aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="var(--primary)" />
      <rect x="12" y="17" width="40" height="9" rx="2" fill="var(--brand)" />
      <rect x="12" y="29" width="40" height="8" rx="2" fill="var(--layer-base)" />
      <rect x="12" y="40" width="40" height="8" rx="2" fill="var(--layer-subbase)" />
    </svg>
  );
}

export function Brand({ className, light }: { className?: string; light?: boolean }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="flex flex-col leading-tight">
        <span className={cn("text-[15px] font-semibold tracking-tight", light && "text-sidebar-foreground")}>
          PaveDesign <span className="text-brand">AI</span>
        </span>
        <span
          className={cn(
            "num text-[10px] uppercase tracking-[0.14em]",
            light ? "text-sidebar-foreground/60" : "text-muted-foreground",
          )}
        >
          AASHTO 1993
        </span>
      </span>
    </span>
  );
}

export function LanguageToggle({ className }: { className?: string }) {
  const { lang, setLang, t } = useI18n();
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={cn("gap-1.5", className)}
      aria-label={t("common.switchLanguage")}
      onClick={() => setLang(lang === "ar" ? "en" : "ar")}
    >
      <Languages className="size-4" />
      {lang === "ar" ? "English" : "العربية"}
    </Button>
  );
}
