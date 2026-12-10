import { Radio, Wallet } from "lucide-react";
import { useTranslations } from "next-intl";
import { Logo } from "@/components/brand/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { LocaleSwitcher } from "./locale-switcher";
import { MobileNav } from "./mobile-nav";

export function AppTopbar() {
  const t = useTranslations("Topbar");

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur">
      <div className="relative flex h-16 items-center gap-2 px-4 md:px-8">
        <MobileNav />
        <Logo href="/app" compactOnMobile className="md:hidden" />

        <div className="ml-auto flex items-center gap-2">
          <Badge
            variant="outline"
            className="h-7 gap-1.5 px-2.5 text-primary-soft"
          >
            <Radio aria-hidden="true" />
            <span className="sr-only">{t("networkLabel")}: </span>
            {t("network")}
          </Badge>

          <LocaleSwitcher />

          {/* Marcador: la conexión real de la billetera llega en el lote 2. */}
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                tabIndex={0}
                className="inline-flex rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
              >
                <Button variant="outline" disabled aria-label={t("connectWallet")}>
                  <Wallet aria-hidden="true" />
                  <span className="hidden sm:inline">{t("connectWallet")}</span>
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>{t("walletSoon")}</TooltipContent>
          </Tooltip>
        </div>
      </div>
    </header>
  );
}
