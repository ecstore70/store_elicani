-- =============================================================================
-- Elicani — publicação de catálogo no marketplace (3.º estado)
-- -----------------------------------------------------------------------------
-- O modelo de publicação passa de 2 para 3 estados, SEM mudar RLS:
--
--   1. EXISTE             → linha em `stores` (como antes);
--   2. PÚBLICO            → `is_active = true` (como antes: vitrine,
--                           proxy e sitemap por loja continuam iguais);
--   3. ELEGÍVEL AO        → `marketplace_enabled = true` (NOVO: a loja
--      MARKETPLACE           aparece na agregação /stores/* da plataforma)
--
-- Por que uma coluna e não uma tabela/enum: o 3.º estado é um SIM/NÃO de
-- publicação por catálogo — a menor mudança limpa possível. A coluna é
-- aditiva, não anulável e com default explícito (qualquer INSERT direto
-- ou client antigo nasce FORA do marketplace até decidir entrar: estado
-- explícito, nunca implícito por omissão de código alheio).
--
-- RLS NÃO muda (nenhuma policy nova): as policies públicas continuam
-- filtrando só `is_active` (estado 2). O estado 3 é filtro de APLICAÇÃO
-- nas queries do marketplace (`.eq("marketplace_enabled", true)` +
-- `.eq("is_active", true)`) — a mesma defesa em profundidade já usada
-- hoje pelo diretório e pelo sitemap. Assim vitrine, checkout, domínios
-- customizados e tudo o que já funciona ficam intocados.
--
-- BACKFILL: o diretório /stores atual lista TODAS as lojas ativas — para
-- que nenhum conteúdo existente suma da noite para o dia, toda loja já
-- ATIVA nasce elegível (grandfathering explícito e documentado). Lojas
-- inativas continuam fora dos dois filtros (como sempre).
--
-- UI: um único checkbox no formulário de loja (onboarding + definições)
-- publica/recolhe o catálogo no marketplace — sem admin de marketplace.
--
-- Idempotente: pode ser re-executada com segurança.
-- Aplicação:  npm run db:push
-- =============================================================================

alter table public.stores
  add column if not exists marketplace_enabled boolean not null default false;

-- Grandfathering: tudo que o diretório já lista hoje continua listado.
-- Só toca linhas que ainda precisam (re-execução = no-op).
update public.stores
set marketplace_enabled = true
where is_active = true
  and marketplace_enabled = false;

comment on column public.stores.marketplace_enabled is
  '3.º estado de publicação: loja ATIVA (is_active) e elegível para a agregação /stores/* da plataforma. RLS continua filtrando só is_active — este campo é filtro de aplicação nas queries do marketplace (defesa em profundidade: sempre acompanhado de is_active = true).';
