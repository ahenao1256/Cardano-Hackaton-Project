import { Construction } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export type PlaceholderPage =
  | "dashboard"
  | "agent"
  | "history"
  | "newVault"
  | "agents"
  | "reports"
  | "marketplace";

type PagePlaceholderProps = {
  page: PlaceholderPage;
  soon?: boolean;
};

// Marcador temporal de las pantallas que se construyen en los siguientes lotes.
export function PagePlaceholder({ page, soon = false }: PagePlaceholderProps) {
  const t = useTranslations("Pages");
  const tNav = useTranslations("Nav");

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl leading-8 font-semibold tracking-tight md:text-3xl md:leading-10">
          {t(`${page}.title`)}
        </h1>
        {soon ? <Badge variant="outline">{tNav("soon")}</Badge> : null}
      </header>
      <Card>
        <CardHeader className="gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Construction aria-hidden="true" className="size-4 text-primary-soft" />
            {t("placeholder")}
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            {t(`${page}.description`)}
          </CardDescription>
        </CardHeader>
      </Card>
    </section>
  );
}
