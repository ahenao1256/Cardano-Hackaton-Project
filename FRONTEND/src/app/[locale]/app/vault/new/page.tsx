import { useTranslations } from "next-intl";
import { CreateVaultForm } from "@/components/vault/create-vault-form";

export default function NewVaultPage() {
  const t = useTranslations("vaultActions.create");

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-6" aria-labelledby="new-vault-title">
      <header className="flex flex-col gap-2">
        <h1
          id="new-vault-title"
          className="text-2xl leading-8 font-semibold tracking-tight md:text-3xl md:leading-10"
        >
          {t("title")}
        </h1>
        <p className="max-w-prose text-sm text-muted-foreground md:text-base">{t("subtitle")}</p>
      </header>
      <CreateVaultForm />
    </section>
  );
}
