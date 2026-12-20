import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { SUPPORTED_LOCALES } from "../i18n/config.ts";
import { createTranslator } from "../i18n/translate.ts";

/**
 * Eliminação de conta/dados — requisito: QUALQUER usuário deve conseguir
 * eliminar a sua conta (ou seja, todos os seus dados). É também o link de
 * "eliminação de conta" exigido no Google Play Console (Data safety).
 *
 * O que estes testes travam:
 *   1. a server action: guard de sessão + e-mail + Admin API + redirect;
 *   2. a chave service_role só no servidor (env.ts, sem NEXT_PUBLIC_);
 *   3. a página PÚBLICA /delete-account (o link do Play) e o card no
 *      painel;
 *   4. o proxy canonicizando /delete-account para o host do app;
 *   5. traduções reais nos 9 idiomas (não caindo no inglês).
 *
 * Roda com `npm test` (cwd = raiz do repositório).
 */
const ROOT = process.cwd();

function file(relative: string): string {
  return readFileSync(path.join(ROOT, relative), "utf8");
}

describe("delete-account: server action", () => {
  const src = file("src/lib/auth/actions.ts");

  it("existe, exige sessão e valida o e-mail no servidor", () => {
    assert.match(src, /export async function deleteAccountAction\(/);
    assert.match(src, /const user = await requireUser\(\);/);
    // O id vem da SESSÃO — nunca do formulário (só a própria conta).
    assert.match(src, /admin\/users\/\$\{user\.id\}/);
    assert.match(src, /formData\.get\("confirmEmail"\)/);
    assert.doesNotMatch(
      src,
      /formData\.get\("userId"\)|formData\.get\("id"\)/,
      "nunca confiar em id vindo do formulário",
    );
  });

  it("apaga via Admin API (service role) e sai da sessão", () => {
    assert.match(src, /method: "DELETE"/);
    assert.match(src, /getSupabaseServiceRoleKey\(\)/);
    assert.match(src, /await supabase\.auth\.signOut\(\)/);
    assert.match(src, /redirect\("\/delete-account\?deleted=1"\)/);
  });

  it("retorna erro genérico (sem vazar detalhes internos)", () => {
    assert.match(
      src,
      /t\("settings\.deleteAccount\.errorFailed"\)/,
      "mensagem de falha amigável e genérica",
    );
    assert.doesNotMatch(
      src,
      /response\.text\(\)|error\.message.*console/,
      "não expor resposta interna ao usuário",
    );
  });
});

describe("delete-account: chave service_role só no servidor", () => {
  it("env.ts expõe getSupabaseServiceRoleKey sem prefixo NEXT_PUBLIC_", () => {
    const env = file("src/lib/env.ts");
    assert.match(env, /export function getSupabaseServiceRoleKey\(\)/);
    assert.match(env, /requireEnv\(\s*"SUPABASE_SERVICE_ROLE_KEY"/);
    // A chave jamais pode virar variável pública.
    assert.doesNotMatch(env, /NEXT_PUBLIC_SUPABASE_SERVICE_ROLE/);
  });

  it(".env.example documenta a variável", () => {
    assert.match(file(".env.example"), /^SUPABASE_SERVICE_ROLE_KEY=$/m);
  });
});

describe("delete-account: superfícies (link do Play + painel)", () => {
  it("página pública /delete-account existe e é pública", () => {
    const page = file("src/app/(auth)/delete-account/page.tsx");
    // Pública: sem requireUser/redirect — o revisor do Play abre sem sessão.
    assert.doesNotMatch(page, /requireUser/);
    assert.match(page, /const user = await getUser\(\);/);
    assert.match(page, /searchParams/);
    assert.match(page, /instant = false/);
    // Fluxo: sem sessão → login com next de volta; com sessão → formulário.
    assert.match(page, /\/login\?next=\/delete-account/);
    assert.match(page, /<DeleteAccountCard/);
    assert.match(page, /deleted === "1"/);
  });

  it("configurações do painel também oferecem a eliminação", () => {
    const settings = file("src/app/app/(dashboard)/settings/page.tsx");
    assert.match(settings, /<DeleteAccountCard locale=\{locale\}/);
  });

  it("componente é client com confirmação por e-mail", () => {
    const card = file("src/components/auth/delete-account-card.tsx");
    assert.match(card, /^"use client";/);
    assert.match(card, /useActionState\(\s*deleteAccountAction/);
    assert.match(card, /name="confirmEmail"/);
    assert.match(card, /disabled=\{!matches \|\| pending\}/);
  });

  it("proxy canoniciza /delete-account para o host do app", () => {
    const proxy = file("src/proxy.ts");
    assert.match(proxy, /pathname === "\/delete-account"/);
  });
});

describe("delete-account: i18n nos 9 idiomas", () => {
  const KEYS = [
    "settings.deleteAccount.title",
    "settings.deleteAccount.warning",
    "settings.deleteAccount.confirmLabel",
    "settings.deleteAccount.button",
    "settings.deleteAccount.errorMismatch",
    "settings.deleteAccount.errorFailed",
    "deleteAccount.pageTitle",
    "deleteAccount.intro",
    "deleteAccount.signInCta",
    "deleteAccount.deleted",
    "deleteAccount.backHome",
  ] as const;

  it("todas as chaves traduzidas e não vazias em todos os idiomas", () => {
    const english = createTranslator("en");
    for (const locale of SUPPORTED_LOCALES) {
      const t = createTranslator(locale);
      for (const key of KEYS) {
        const value = t(key);
        assert.ok(value.trim().length > 0, `${locale}: ${key} vazia`);
        // Tradução REAL: fora do inglês, o valor não pode ser o texto EN.
        if (locale !== "en") {
          assert.notEqual(
            value,
            english(key),
            `${locale}: ${key} sem tradução (cai no inglês)`,
          );
        }
      }
    }
  });
});
