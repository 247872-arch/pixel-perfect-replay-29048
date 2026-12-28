import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { Brand, LanguageToggle } from "@/components/app/Brand";
import { useI18n } from "@/lib/i18n";

const NAV = [
  { to: "/", key: "nav.dashboard" },
  { to: "/calculator", key: "nav.calculator" },
  { to: "/results", key: "nav.results" },
  { to: "/analyzer", key: "nav.analyzer" },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-sm">
        <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-2.5 md:grid-cols-[auto_minmax(0,1fr)_auto]">
          <Link to="/" className="min-w-0">
            <Brand />
          </Link>
          <LanguageToggle className="md:order-3" />
          <nav className="col-span-2 flex gap-1 md:col-span-1 md:justify-center" aria-label="Main">
            {NAV.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                activeOptions={{ exact: true }}
                className="flex-1 rounded-md px-1.5 py-1.5 text-center text-[13px] sm:px-3 sm:text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:flex-none"
                activeProps={{ className: "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground" }}
              >
                {t(item.key)}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
