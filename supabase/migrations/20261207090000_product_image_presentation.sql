-- =============================================================================
-- Elicani — Apresentação de imagem de produto (modos auto/marketplace/promotional)
-- -----------------------------------------------------------------------------
-- Adiciona:
--   • coluna products.image_presentation (text, NOT NULL, default 'auto')
--     → como a UI DEVE apresentar a imagem (a imagem original NUNCA muda)
--   • recreate do ranking marketplace_products_by_sales devolvendo também
--     `image_presentation` (o carril "mais vendidos" usa o mesmo sistema)
--
-- Por que uma coluna e não inferência por URL:
--   • a plataforma não processa nem regrava a imagem (bucket `product-media`
--     guarda o ORIGINAL `{store_id}/{uuid}.{ext}`); a inteligência de
--     apresentação (aparar margem de fundo) roda NO CLIENTE por render;
--   • o comerciante só escolhe entre 3 modos de alto nível (nenhum controle
--     técnico x/y/scale) — default `auto` cobre a maioria sem tocar em nada;
--   • retrocompatível: produtos existentes nascem em 'auto' (fast default,
--     sem backfill, sem reprocessamento, sem ação do comerciante).
--
-- Constraint CHECK (enum explícito): valores fora da lista nunca entram —
-- a action também normaliza no servidor (defesa em profundidade).
--
-- Idempotente: re-executar é seguro (add column if not exists; drop
-- if exists + add da constraint; create or replace function).
-- Aplicação:  npm run db:push
-- =============================================================================

alter table public.products
  add column if not exists image_presentation text
  not null
  default 'auto';

-- CHECK não tem `if not exists` → drop + add é o padrão idempotente.
alter table public.products
  drop constraint if exists products_image_presentation_check;

alter table public.products
  add constraint products_image_presentation_check
  check (image_presentation in ('auto', 'marketplace', 'promotional'));

comment on column public.products.image_presentation is
  'Modo de apresentação da imagem na UI (auto|marketplace|promotional). A imagem original nunca é alterada; a lógica viva está em src/lib/catalog/image-presentation.ts. Default auto (sem ação do comerciante).';

-- -----------------------------------------------------------------------------
-- Ranking GLOBAL: mesmo corpo de 20261206120001 + `image_presentation`.
-- (create or replace mantém signature/grants/comment; comentário atualizado
--  para citar o campo novo.)
-- -----------------------------------------------------------------------------
create or replace function public.marketplace_products_by_sales(
  p_store_ids uuid[],
  p_limit integer default 12
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with target_stores as (
    -- O definidor está FORA do RLS: filtrar loja ATIVA e ELEGÍVEL aqui é
    -- obrigatório (estado 3 do modelo de publicação + estado 2).
    select s.id, s.currency
    from public.stores s
    where s.id = any (p_store_ids)
      and s.is_active = true
      and s.marketplace_enabled = true
  ),
  valid_sales as (
    -- Unidades vendidas por produto, só de vendas VÁLIDAS (mesma
    -- whitelist de `isValidSale`) e de itens ligados a um produto do
    -- catálogo (item avulso sem produto nunca ranqueia).
    select oi.product_id as sold_product_id, sum(oi.qty) as sold_units
    from public.order_items oi
    join public.orders o
      on o.id = oi.order_id
     and o.store_id = oi.store_id
    where oi.store_id in (select id from target_stores)
      and o.status in ('pending', 'confirmed', 'completed')
      and oi.product_id is not null
    group by oi.product_id
  ),
  candidates as (
    -- Produtos disponíveis das lojas alvo com unidades REAIS (0 nunca
    -- vendeu — o gate `units > 0` lá embaixo descarta).
    select
      t.id as store_id,
      t.currency,
      p.id,
      p.category_id,
      p.name,
      p.description,
      p.price,
      p.promo_price,
      p.slug,
      p.image_url,
      p.image_presentation,
      p.is_available,
      p.is_featured,
      p.sort_order,
      p.created_at,
      coalesce(v.sold_units, 0) as units
    from public.products p
    join target_stores t on t.id = p.store_id
    left join valid_sales v on v.sold_product_id = p.id
    where p.is_available = true
  ),
  ranked as (
    -- Ranking GLOBAL (sem partition por loja): unidades DESC → destaque →
    -- recente → id. Os zeros caem no fim da MESMA ordenação e morrem no
    -- gate — a prateleira só mostra quem tem venda real.
    select
      c.*,
      row_number() over (
        order by
          c.units desc,
          c.is_featured desc,
          c.created_at desc,
          c.id desc
      ) as position
    from candidates c
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'store_id', r.store_id,
        'rank', r.position,
        'units', r.units,
        'currency', r.currency,
        'id', r.id,
        'category_id', r.category_id,
        'name', r.name,
        'description', r.description,
        'price', r.price,
        'promo_price', r.promo_price,
        'slug', r.slug,
        'image_url', r.image_url,
        'image_presentation', r.image_presentation,
        'is_available', r.is_available,
        'is_featured', r.is_featured,
        'sort_order', r.sort_order
      )
      order by r.position
    ),
    '[]'::jsonb
  )
  from ranked r
  where r.units > 0
    and r.position <= least (greatest (coalesce(p_limit, 12), 1), 20);
$$;

comment on function public.marketplace_products_by_sales(uuid[], integer) is
  'Ranking GLOBAL de vendas do marketplace (/stores/*): unidades reais por produto (vendas válidas: pending|confirmed|completed — mesma regra de isValidSale) nas lojas ATIVAS + marketplace_enabled, ordenado globalmente por unidades DESC. Devolve jsonb com campos do produto (inclui image_presentation) + store_id + units + rank — NUNCA PII. Só produtos com units > 0 (a prateleira nunca mostra venda inexistente).';

-- O público (anon) precisa do resultado para servir /stores/*; o
-- authenticated também (mesma lógica em qualquer contexto de sessão).
revoke execute on function public.marketplace_products_by_sales(uuid[], integer) from public;
grant execute on function public.marketplace_products_by_sales(uuid[], integer) to anon;
grant execute on function public.marketplace_products_by_sales(uuid[], integer) to authenticated;

-- -----------------------------------------------------------------------------
-- Showcase do diretório (carril POR LOJA em /stores/*): mesmo corpo de
-- 20261130120000 + `image_presentation` — o carril usa o MESMO sistema de
-- apresentação que o resto da plataforma (modo do comerciante respeitado).
-- Lista de venda válida idêntica (paridade travada em
-- src/lib/catalog/showcase-selection.test.ts).
-- -----------------------------------------------------------------------------
create or replace function public.showcase_products_by_sales(
  p_store_ids uuid[],
  p_limit integer default 5
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with target_stores as (
    -- O definidor está FORA do RLS: filtrar lojas ATIVAS aqui é obrigatório.
    select s.id, s.currency
    from public.stores s
    where s.id = any (p_store_ids)
      and s.is_active = true
  ),
  valid_sales as (
    -- Unidades vendidas por produto, só de vendas VÁLIDAS (mesma whitelist
    -- de `isValidSale`) e de itens ligados a um produto do catálogo
    -- (item avulso sem produto nunca ranqueia).
    select oi.product_id as sold_product_id, sum(oi.qty) as sold_units
    from public.order_items oi
    join public.orders o
      on o.id = oi.order_id
     and o.store_id = oi.store_id
    where oi.store_id in (select id from target_stores)
      and o.status in ('pending', 'confirmed', 'completed')
      and oi.product_id is not null
    group by oi.product_id
  ),
  candidates as (
    -- Produtos disponíveis das lojas alvo + unidades (0 quando nunca vendeu).
    select
      t.id as store_id,
      t.currency,
      p.id,
      p.category_id,
      p.name,
      p.description,
      p.price,
      p.promo_price,
      p.slug,
      p.image_url,
      p.image_presentation,
      p.is_available,
      p.is_featured,
      p.sort_order,
      p.created_at,
      coalesce(v.sold_units, 0) as units
    from public.products p
    join target_stores t on t.id = p.store_id
    left join valid_sales v on v.sold_product_id = p.id
    where p.is_available = true
  ),
  ranked as (
    -- Prioridade 1 POR LOJA: unidades DESC → destaque do comerciante →
    -- mais recente → id (desempate determinístico, nunca aleatório; os
    -- zeros caem no fim da MESMA ordenação, servindo de preenchimento).
    -- `store_units > 0` é o GATE: loja sem venda válida não aparece aqui
    -- e cai para o destaque/fallback em TypeScript.
    select
      c.*,
      max(c.units) over (partition by c.store_id) as store_units,
      row_number() over (
        partition by c.store_id
        order by
          c.units desc,
          c.is_featured desc,
          c.created_at desc,
          c.id desc
      ) as position
    from candidates c
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'store_id', r.store_id,
        'rank', r.position,
        'currency', r.currency,
        'id', r.id,
        'category_id', r.category_id,
        'name', r.name,
        'description', r.description,
        'price', r.price,
        'promo_price', r.promo_price,
        'slug', r.slug,
        'image_url', r.image_url,
        'image_presentation', r.image_presentation,
        'is_available', r.is_available,
        'is_featured', r.is_featured,
        'sort_order', r.sort_order
      )
      order by r.store_id, r.position
    ),
    '[]'::jsonb
  )
  from ranked r
  where r.store_units > 0
    and r.position <= least (greatest (coalesce(p_limit, 5), 1), 20);
$$;

comment on function public.showcase_products_by_sales(uuid[], integer) is
  'Seleção priorizada do diretório /stores: ranqueia por loja os produtos disponíveis por unidades vendidas (vendas válidas: pending|confirmed|completed — mesma regra de isValidSale), só para lojas ATIVAS com venda válida. Devolve jsonb com campos do produto (inclui image_presentation) + store_id + rank — NUNCA PII. Gate: lojas sem venda não aparecem (caem para destaque/fallback em TS).';

revoke execute on function public.showcase_products_by_sales(uuid[], integer) from public;
grant execute on function public.showcase_products_by_sales(uuid[], integer) to anon;
grant execute on function public.showcase_products_by_sales(uuid[], integer) to authenticated;
