import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Toaster } from "sonner";
import { QueryProvider } from "@/app/providers/query-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { routing } from "@/i18n/routing";
import { WalletProvider } from "@/lib/wallet";
import { cn } from "@/lib/utils";
import "../globals.css";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata");
  return {
    title: t("title"),
    description: t("description"),
  };
}

// Layout raíz: el segmento [locale] es el parámetro raíz de la app.
export default async function LocaleLayout({ children }: LayoutProps<"/[locale]">) {
  const locale = await getLocale();

  return (
    <html
      lang={locale}
      className={cn("dark h-full", GeistSans.variable, GeistMono.variable)}
    >
      <body className="min-h-full">
        <NextIntlClientProvider>
          <QueryProvider>
            <WalletProvider>
              <TooltipProvider>{children}</TooltipProvider>
            </WalletProvider>
            <Toaster theme="dark" position="bottom-right" />
          </QueryProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
