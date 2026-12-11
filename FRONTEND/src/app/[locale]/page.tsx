import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Logo } from "@/components/brand/logo";
import { TeamCredit } from "@/components/brand/team-credit";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

// Landing provisional: el contenido completo llega en el lote 7.
export default function LandingPage() {
  const t = useTranslations("Landing");

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-16 items-center justify-between gap-4 px-4 md:px-8">
        <Logo />
        <LocaleSwitcher />
      </header>

      <main className="flex flex-1 items-center px-4 py-16 md:px-8">
        <section className="mx-auto flex w-full max-w-3xl flex-col items-start gap-6">
          <p className="text-label text-primary-soft">{t("eyebrow")}</p>
          <h1 className="text-4xl leading-tight font-bold tracking-tight text-balance md:text-5xl md:leading-[56px] md:tracking-[-1.5px]">
            {t("title")}
          </h1>
          <span aria-hidden="true" className="h-px w-24 bg-iridescent" />
          <p className="max-w-2xl text-base leading-6 text-pretty text-muted-foreground md:text-lg">
            {t("subtitle")}
          </p>
          <Button asChild variant="iridescent" size="lg">
            <Link href="/app">
              {t("launch")}
              <ArrowRight aria-hidden="true" data-icon="inline-end" />
            </Link>
          </Button>
        </section>
      </main>

      <footer className="flex h-16 items-center border-t border-border px-4 md:px-8">
        <TeamCredit />
      </footer>
    </div>
  );
}
