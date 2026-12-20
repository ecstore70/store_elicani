# Eliminação de conta e dados

Requisito: **qualquer usuário** deve conseguir eliminar a sua conta — e,
com ela, **todos os seus dados**. É também o link de "eliminação de
conta" exigido pelo **Google Play Console** (Data safety → contas →
URL de eliminação).

## Link para o Play Console

```
https://app.elicani.site/delete-account
```

- **Pública** (sem sessão): mostra a explicação do que será apagado e o
  botão "Iniciar sessão para eliminar a conta" → `/login?next=/delete-account`
  volta para a mesma página após o login;
- **Com sessão**: exibe o formulário (digitar o próprio e-mail para
  confirmar → botão destrutivo habilitado);
- noindex no grupo `(auth)` (não entra no sitemap) — o Play não exige
  indexação, apenas acessibilidade da URL;
- o proxy canoniciza o caminho para o host do app (`app.elicani.site`),
  qualquer host alternativo redireciona para lá.

Também há o mesmo card nas **Configurações do painel** (`/app/settings`,
zona de perigo).

## O que é apagado

A `deleteAccountAction` chama a **Admin API** (`DELETE /auth/v1/admin/users/{id}`)
com a `SUPABASE_SERVICE_ROLE_KEY` (só no servidor). O DELETE de
`auth.users` dispara as cascatas do schema:

```
auth.users ─cascade→ profiles ─cascade→ stores ─cascade→
  categories, products ─cascade→ product_media, product_page_blocks,
  orders ─cascade→ order_items, store_faq_items, store_events,
  store_domains
```

Ou seja: **conta, loja, produtos, pedidos, clientes, mídia, FAQ e
domínios** num único statement. Imagens já enviadas ao Storage não são
removidas (arquivos órfãos — ver "Pendências").

## Segurança

- o `id` vem da **sessão** (`requireUser`), nunca do formulário — só dá
  para eliminar a própria conta;
- o servidor **revalida** o e-mail digitado (`confirmEmail`);
- a chave `service_role` nunca sai do servidor (sem `NEXT_PUBLIC_`);
- erros são genéricos (sem vazar detalhes internos);
- pós-eliminação: `signOut` local + redirect para
  `/delete-account?deleted=1` (mensagem de sucesso).

## Requisitos de implantação

1. `SUPABASE_SERVICE_ROLE_KEY` presente no **Vercel** (está em
   `.env.local`, que veio do pull do Vercel — confirmar no dashboard);
2. sem migrations novas: as cascatas já existem desde o schema inicial.

## Verificação

- `npm test` → `src/lib/auth/delete-account.test.ts` (action, env,
  página pública, painel, proxy, 9 idiomas);
- manual: abrir o link **deslogado** → vê CTA; logar → formulário →
  digitar e-mail errado (botão inerte) → e-mail certo → conta some e a
  página mostra sucesso; tentar logar de novo → credenciais inválidas.

## Pendências

- Storage: apagar os arquivos de imagens do usuário (buckets) junto com
  a conta — hoje ficam órfãos;
- ao ativar **Play App Signing**, atualizar o fingerprint em
  `public/.well-known/assetlinks.json`.
