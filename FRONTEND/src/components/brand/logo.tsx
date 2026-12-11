import { useTranslations } from "next-intl";
import { LogoMark } from "@/components/brand/logo-mark";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

type LogoProps = {
  href?: "/" | "/app";
  className?: string;
  // Oculta el nombre en pantallas angostas para ahorrar espacio.
  compactOnMobile?: boolean;
};

export function Logo({ href = "/", className, compactOnMobile = false }: LogoProps) {
  const t = useTranslations("Brand");

  return (
    <Link
      href={href}
      aria-label={t("home")}
      className={cn(
        "inline-flex min-h-10 items-center gap-2 rounded-lg pr-1 font-semibold tracking-tight text-foreground transition-colors duration-200 hover:text-primary-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none",
        className,
      )}
    >
      <LogoMark className="size-9" />
      <span className={cn(compactOnMobile && "hidden sm:inline")}>{t("name")}</span>
    </Link>
  );
}
