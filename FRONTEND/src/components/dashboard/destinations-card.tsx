"use client";

import { Check, Copy } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { displayDestination } from "@/lib/data/display";

const COPIED_FEEDBACK_MS = 1_500;

export function DestinationsCard({ destinations }: { destinations: string[] }) {
  const t = useTranslations("Dashboard");

  return (
    <Card className="gap-4 rounded-xl [--card-spacing:--spacing(6)]">
      <CardHeader className="gap-1">
        <CardTitle className="text-lg leading-7 font-semibold">{t("destinationsTitle")}</CardTitle>
        <CardDescription className="text-muted-foreground">{t("destinationsDescription")}</CardDescription>
      </CardHeader>
      <CardContent>
        {destinations.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("destinationsEmpty")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {destinations.map((destination) => (
              <DestinationRow key={destination} destination={destination} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function DestinationRow({ destination }: { destination: string }) {
  const t = useTranslations("Dashboard");
  const [copied, setCopied] = useState(false);
  const short = displayDestination(destination);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(destination);
      setCopied(true);
      toast.success(t("toastCopied"));
    } catch {
      toast.error(t("toastCopyFailed"));
    }
  }

  return (
    <li className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-border bg-popover/60 py-1 pr-1 pl-3">
      <span className="min-w-0 truncate font-mono text-sm" title={destination}>
        {short}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={copy}
        aria-label={t("copyDestination", { address: short })}
      >
        {copied ? <Check aria-hidden="true" className="text-primary-soft" /> : <Copy aria-hidden="true" />}
      </Button>
    </li>
  );
}
