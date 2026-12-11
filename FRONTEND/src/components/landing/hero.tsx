import { ArrowDown, ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { VaultPreview } from "./vault-preview";

export function Hero() {
  const t = useTranslations("Landing.hero");

  return (
    <section
      aria-labelledby="hero-title"
      className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 pt-10 pb-16 md:px-8 md:pt-16 md:pb-24 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16"
    >
      <div className="flex min-w-0 flex-col items-start gap-6">
        <p className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-foreground">
          <span aria-hidden="true" className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary-soft opacity-60 motion-reduce:animate-none" />
            <span className="relative inline-flex size-2 rounded-full bg-primary-soft" />
          </span>
          {t("badge")}
        </p>

        <p className="max-w-xl text-lg leading-7 text-pretty text-muted-foreground">{t("problem")}</p>

        <h1
          id="hero-title"
          className="text-4xl leading-[1.1] font-bold tracking-tight text-balance sm:text-5xl md:text-[3.5rem] md:tracking-[-1.5px]"
        >
          {t("title")}
        </h1>

        <span aria-hidden="true" className="h-px w-24 bg-iridescent" />

        <p className="max-w-xl text-base leading-7 text-pretty text-muted-foreground">{t("subtitle")}</p>

        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Button asChild variant="iridescent" size="lg">
            <Link href="/app">
              {t("ctaPrimary")}
              <ArrowRight aria-hidden="true" data-icon="inline-end" />
            </Link>
          </Button>
          <Button asChild variant="ghost" size="lg">
            <a href="#demo">
              {t("ctaSecondary")}
              <ArrowDown aria-hidden="true" data-icon="inline-end" />
            </a>
          </Button>
        </div>
      </div>

      <VaultPreview />
    </section>
  );
}
