import type { Metadata } from "next";
import Link from "next/link";
import { DeleteAccountCard } from "@/components/auth/delete-account-card";
import { FormAlert } from "@/components/shared/form-alert";
import { Button } from "@/components/ui/button";
import { getUser } from "@/lib/auth/session";
import { getLocale } from "@/lib/i18n/locale";
import { createTranslator } from "@/lib/i18n/translate";

export async function generateMetadata(): Promise<Metadata> {
  const t = createTranslator(await getLocale());
  return { title: t("deleteAccount.pageTitle") };
}

/**
 * Página de eliminação de conta — URL pública usada no GOOGLE PLAY
 * CONSOLE (Data safety → eliminação de conta):
 *
 *   https://app.elicani.site/delete-account
 *
 * É pública de propósito: o revisor do Play abre o link sem sessão e vê
 * o fluxo (explicação + "iniciar sessão para eliminar"). Com sessão, o
 * formulário de confirmação aparece na mesma página. O layout (auth)
 * garante noindex; o proxy canoniciza o host.
 *
 * Rota dinâmica por natureza: lê a sessão (getUser) e o cookie de idioma.
 */
export const instant = false;

export default async function DeleteAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ deleted?: string }>;
}) {
  const locale = await getLocale();
  const t = createTranslator(locale);
  const { deleted } = await searchParams;
  const user = await getUser();

  return (
    <div className="space-y-6">
      {deleted === "1" ? (
        <>
          <FormAlert tone="success">{t("deleteAccount.deleted")}</FormAlert>
          <Button asChild variant="outline" className="w-full">
            <Link href="/">{t("deleteAccount.backHome")}</Link>
          </Button>
        </>
      ) : (
        <>
          <div className="space-y-2">
            <h1 className="text-xl font-semibold tracking-tight">
              {t("deleteAccount.pageTitle")}
            </h1>
            <p className="text-sm text-muted-foreground">
              {t("deleteAccount.intro")}
            </p>
          </div>
          {user ? (
            <DeleteAccountCard locale={locale} email={user.email ?? ""} />
          ) : (
            <Button asChild className="w-full">
              <Link href="/login?next=/delete-account">
                {t("deleteAccount.signInCta")}
              </Link>
            </Button>
          )}
        </>
      )}
    </div>
  );
}
