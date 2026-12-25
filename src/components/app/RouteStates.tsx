import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

export function RouteError({ error, reset }: ErrorComponentProps) {
  const { t } = useI18n();
  const router = useRouter();
  console.error(error);
  return (
    <div className="panel mx-auto mt-10 max-w-md p-6 text-center">
      <p className="text-sm text-muted-foreground">{t("common.loadFailed")}</p>
      <Button
        className="mt-4"
        onClick={() => {
          void router.invalidate();
          reset();
        }}
      >
        {t("common.retry")}
      </Button>
    </div>
  );
}

export function ProjectNotFound() {
  const { t } = useI18n();
  return (
    <div className="panel mx-auto mt-10 max-w-md p-6 text-center">
      <p className="text-sm text-muted-foreground">{t("common.notFound")}</p>
      <Button asChild className="mt-4">
        <Link to="/dashboard">{t("common.backToDashboard")}</Link>
      </Button>
    </div>
  );
}
