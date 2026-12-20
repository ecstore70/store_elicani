"use client";

import { useActionState, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { FormAlert } from "@/components/shared/form-alert";
import { TextField } from "@/components/store/fields";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { deleteAccountAction } from "@/lib/auth/actions";
import { INITIAL_AUTH_STATE } from "@/lib/auth/types";
import type { Locale } from "@/lib/i18n/config";
import { createTranslator } from "@/lib/i18n/translate";

/**
 * Zona de perigo: eliminação da CONTA e de TODOS os dados do usuário.
 *
 * Usada em dois lugares com a mesma server action:
 *  • página pública `/delete-account` (link de elimina de conta do
 *    Google Play Console — fluxo: entrar → confirmar e-mail → eliminar);
 *  • card no fim das Configurações do painel.
 *
 * O botão só habilita quando o e-mail digitado confere (UX); a
 * validação de verdade é no servidor, em `deleteAccountAction`.
 */
export function DeleteAccountCard({
  locale,
  email,
}: {
  locale: Locale;
  email: string;
}) {
  const t = createTranslator(locale);
  const [state, formAction, pending] = useActionState(
    deleteAccountAction,
    INITIAL_AUTH_STATE,
  );
  const [confirmEmail, setConfirmEmail] = useState("");

  const matches =
    email.length > 0 &&
    confirmEmail.trim().toLowerCase() === email.trim().toLowerCase();

  return (
    <Card className="border-destructive/30">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base tracking-tight text-destructive">
          <Trash2 aria-hidden="true" className="size-4" />
          {t("settings.deleteAccount.title")}
        </CardTitle>
        <CardDescription>{t("settings.deleteAccount.warning")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          {state.error && <FormAlert tone="error">{state.error}</FormAlert>}
          <TextField
            name="confirmEmail"
            type="email"
            autoComplete="email"
            label={t("settings.deleteAccount.confirmLabel")}
            placeholder={email}
            value={confirmEmail}
            onChange={(event) => setConfirmEmail(event.target.value)}
          />
          <Button
            type="submit"
            variant="destructive"
            disabled={!matches || pending}
          >
            {pending && (
              <Loader2 aria-hidden="true" className="animate-spin" />
            )}
            {t("settings.deleteAccount.button")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
