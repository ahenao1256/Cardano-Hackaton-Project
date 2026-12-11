import { Radio } from "lucide-react";
import { useTranslations } from "next-intl";
import { Logo } from "@/components/brand/logo";
import { Badge } from "@/components/ui/badge";
import { TopbarRevokeButton } from "@/components/vault/revoke-owned-vault";
import { WalletButton } from "@/components/wallet/wallet-button";
import { WalletNetworkBanner } from "@/components/wallet/wallet-network-banner";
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

          <TopbarRevokeButton />

          <LocaleSwitcher />

          <WalletButton />
        </div>
      </div>
      <WalletNetworkBanner />
    </header>
  );
}
