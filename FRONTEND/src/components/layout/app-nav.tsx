"use client";

import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import {
  PRIMARY_NAV,
  UPCOMING_NAV,
  isActivePath,
  type NavItem,
} from "./nav-items";

type AppNavProps = {
  onNavigate?: () => void;
  className?: string;
};

export function AppNav({ onNavigate, className }: AppNavProps) {
  const t = useTranslations("Nav");
  const pathname = usePathname();

  const renderItem = (item: NavItem) => {
    const active = isActivePath(pathname, item.href);
    const Icon = item.icon;

    return (
      <li key={item.href}>
        <Link
          href={item.href}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:min-h-10",
            active
              ? "bg-popover text-foreground"
              : "text-muted-foreground hover:bg-popover/60 hover:text-foreground",
          )}
        >
          <Icon
            aria-hidden="true"
            className={cn("size-4 shrink-0", active && "text-primary-soft")}
          />
          <span className="flex-1 truncate">{t(item.labelKey)}</span>
          {item.soon ? (
            <Badge variant="outline" className="text-muted-foreground">
              {t("soon")}
            </Badge>
          ) : null}
        </Link>
      </li>
    );
  };

  return (
    <nav aria-label={t("label")} className={cn("flex flex-col gap-3 p-3", className)}>
      <ul className="flex flex-col gap-1">{PRIMARY_NAV.map(renderItem)}</ul>
      <Separator />
      <ul className="flex flex-col gap-1">{UPCOMING_NAV.map(renderItem)}</ul>
    </nav>
  );
}
