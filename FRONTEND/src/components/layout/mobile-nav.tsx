"use client";

import { Menu, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { AppNav } from "./app-nav";

// Menú desplegable del sidebar para pantallas angostas (< md).
export function MobileNav() {
  const t = useTranslations("Nav");
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <div className="md:hidden">
      <Button
        variant="ghost"
        size="icon"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? t("closeMenu") : t("openMenu")}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
      </Button>
      {open ? (
        <div
          id={panelId}
          className="absolute inset-x-0 top-full z-40 border-b border-border bg-card shadow-lg"
        >
          <AppNav onNavigate={() => setOpen(false)} />
        </div>
      ) : null}
    </div>
  );
}
