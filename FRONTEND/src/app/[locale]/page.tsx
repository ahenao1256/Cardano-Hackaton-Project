import { useTranslations } from "next-intl";
import { AttackDemo } from "@/components/landing/attack-demo";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { LandingHeader } from "@/components/landing/landing-header";
import { FinalCta, LandingFooter } from "@/components/landing/landing-footer";
import { Metrics } from "@/components/landing/metrics";
import { SectionHeading } from "@/components/landing/section-heading";

export default function LandingPage() {
  const t = useTranslations("Landing");

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t("skipToContent")}
      </a>
      <LandingHeader />

      <main id="main" className="flex-1">
        <Hero />
        <Metrics />
        <HowItWorks />

        <section
          id="demo"
          aria-labelledby="demo-title"
          className="mx-auto w-full max-w-6xl scroll-mt-8 px-4 py-16 md:px-8 md:py-24"
        >
          <SectionHeading id="demo-title" eyebrow={t("demo.eyebrow")} title={t("demo.title")}>
            <p className="text-base leading-7 text-pretty text-muted-foreground">{t("demo.intro")}</p>
          </SectionHeading>
          <AttackDemo />
        </section>

        <FinalCta />
      </main>

      <LandingFooter />
    </div>
  );
}
