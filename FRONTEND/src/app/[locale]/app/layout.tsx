import { useTranslations } from "next-intl";
import { Logo } from "@/components/brand/logo";
import { TeamCredit } from "@/components/brand/team-credit";
import { AppNav } from "@/components/layout/app-nav";
import { AppTopbar } from "@/components/layout/app-topbar";

export default function AppLayout({ children }: LayoutProps<"/[locale]/app">) {
  const t = useTranslations("Nav");

  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-popover px-4 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {t("skipToContent")}
      </a>

      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-border bg-card md:flex">
        <div className="flex h-16 items-center border-b border-border px-4">
          <Logo href="/app" />
        </div>
        <AppNav className="flex-1 overflow-y-auto" />
        <TeamCredit className="border-t border-border px-4 py-4" />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <AppTopbar />
        <main id="main" tabIndex={-1} className="flex-1 px-4 py-6 focus:outline-none md:px-8 md:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
