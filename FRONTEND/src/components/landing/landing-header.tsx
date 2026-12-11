import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Logo } from "@/components/brand/logo";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

const NAV_LINK =
  "rounded-md px-2 py-1 text-sm text-muted-foreground transition-colors duration-200 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export function LandingHeader() {
  const t = useTranslations("Landing");

  return (
    <header className="relative z-10 mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 md:px-8">
      <Logo compactOnMobile />
      <nav aria-label={t("nav.label")} className="hidden items-center gap-4 md:flex">
        <a href="#how" className={NAV_LINK}>
          {t("nav.how")}
        </a>
        <a href="#demo" className={NAV_LINK}>
          {t("nav.demo")}
        </a>
      </nav>
      <div className="flex items-center gap-2">
        <LocaleSwitcher />
        <Button asChild size="sm" className="hidden sm:inline-flex">
          <Link href="/app">
            {t("nav.openApp")}
            <ArrowRight aria-hidden="true" data-icon="inline-end" />
          </Link>
        </Button>
      </div>
    </header>
  );
}
