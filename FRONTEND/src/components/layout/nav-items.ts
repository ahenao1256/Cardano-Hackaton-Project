import {
  Bot,
  FileBarChart,
  History,
  LayoutDashboard,
  PlusCircle,
  Store,
  Users,
  type LucideIcon,
} from "lucide-react";

export type NavLabelKey =
  | "dashboard"
  | "agentConsole"
  | "history"
  | "newVault"
  | "agents"
  | "reports"
  | "marketplace";

export type NavHref =
  | "/app"
  | "/app/agent"
  | "/app/history"
  | "/app/vault/new"
  | "/app/agents"
  | "/app/reports"
  | "/app/marketplace";

export type NavItem = {
  href: NavHref;
  labelKey: NavLabelKey;
  icon: LucideIcon;
  // Las secciones en construcción llevan el badge "Soon".
  soon: boolean;
};

export const PRIMARY_NAV = [
  { href: "/app", labelKey: "dashboard", icon: LayoutDashboard, soon: false },
  { href: "/app/agent", labelKey: "agentConsole", icon: Bot, soon: false },
  { href: "/app/history", labelKey: "history", icon: History, soon: false },
  { href: "/app/vault/new", labelKey: "newVault", icon: PlusCircle, soon: false },
] as const satisfies readonly NavItem[];

export const UPCOMING_NAV = [
  { href: "/app/agents", labelKey: "agents", icon: Users, soon: true },
  { href: "/app/reports", labelKey: "reports", icon: FileBarChart, soon: true },
  { href: "/app/marketplace", labelKey: "marketplace", icon: Store, soon: true },
] as const satisfies readonly NavItem[];

export function isActivePath(pathname: string, href: NavHref): boolean {
  if (href === "/app") return pathname === "/app";
  return pathname === href || pathname.startsWith(`${href}/`);
}
