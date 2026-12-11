import { ArrowRight, CodeXml } from "lucide-react";
import { useTranslations } from "next-intl";
import { LogoMark } from "@/components/brand/logo-mark";
import { TeamCredit } from "@/components/brand/team-credit";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { REPO_URL } from "./proof-links";

export function FinalCta() {
  const t = useTranslations("Landing.finalCta");

  return (
    <section aria-labelledby="final-cta-title" className="mx-auto w-full max-w-6xl px-4 py-16 md:px-8 md:py-24">
      <div className="relative overflow-hidden rounded-2xl border border-border bg-card px-6 py-12 sm:px-12">
        <span aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-iridescent" />
        <div className="flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex max-w-xl flex-col gap-3">
            <h2 id="final-cta-title" className="text-2xl leading-8 font-semibold tracking-tight text-balance md:text-[2rem] md:leading-10">
              {t("title")}
            </h2>
            <p className="text-base leading-7 text-pretty text-muted-foreground">{t("body")}</p>
          </div>
          <Button asChild variant="iridescent" size="lg" className="w-full sm:w-auto">
            <Link href="/app">
              {t("cta")}
              <ArrowRight aria-hidden="true" data-icon="inline-end" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

export function LandingFooter() {
  const t = useTranslations("Landing.footer");

  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 md:flex-row md:items-center md:justify-between md:px-8">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <LogoMark simple className="size-6" />
            <TeamCredit />
          </div>
          <p className="text-xs text-muted-foreground">{t("network")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t("repoLabel")}
            className="inline-flex min-h-10 items-center gap-2 rounded-md text-muted-foreground transition-colors duration-200 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <CodeXml aria-hidden="true" className="size-4" />
            {t("repo")}
          </a>
          <span className="text-muted-foreground">{t("builtOn")}</span>
        </div>
      </div>
    </footer>
  );
}
