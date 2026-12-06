-- =============================================================================
-- Elicani — Ranking GLOBAL de vendas para o marketplace (/stores/*)
-- -----------------------------------------------------------------------------
-- Adiciona:
--   • função marketplace_products_by_sales(p_store_ids uuid[], p_limit integer)
--     → jsonb (array) com os produtos mais vendidos do marketplace INTEIRO
--
-- Por que a função NOVA e não reaproveitar `showcase_products_by_sales`:
--   • a atual ranqueia POR LOJA (`row_number() over (partition by
--     store_id)`) — serve ao carril individual de cada vitrine no
--     diretório, não a uma prateleira única "mais vendidos" do
--     marketplace;
--   • a atual NÃO devolve `units` — o marketplace só rotula "vendido(s)"
--     com o dado real na cara, e o gate `units > 0` aqui dentro garante
--     que a prateleira NUNCA mostre produto sem venda (a atual preenche
--     com zeros no fim da ordem, comportamento correto para o caso dela).
--
-- Mesmas garantias da função original, espelhadas (nada de novo em
-- segurança): SECURITY DEFINER fora do RLS com os filtros OBRIGATÓRIOS
-- dentro (loja ATIVA + ELEGÍVEL ao marketplace + produto disponível);
-- whitelist de venda válida idêntica a `isValidSale`
-- (pending | confirmed | completed — travada por teste de paridade em
-- src/lib/catalog/showcase-selection.test.ts); devolve SOMENTE campos de
-- produto + store_id + units + rank — NUNCA PII (nada de cliente,
-- encomenda, totais ou dados agregados de pessoas).
--
-- Ordem global determinística: unidades DESC → destaque → mais recente →
-- id (desempate estável, nunca aleatório). `p_limit` clampado 1..20.
--
-- Desempenho: uma única passagem para todas as lojas pedidas (sem N+1);
-- os índices existentes `order_items_store_product_idx` e
-- `orders_store_status_idx` cobrem a agregação (nenhum índice novo).
-- Idempotente: re-executar é seguro.
-- Aplicação:  npm run db:push
-- =============================================================================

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
  'Ranking GLOBAL de vendas do marketplace (/stores/*): unidades reais por produto (vendas válidas: pending|confirmed|completed — mesma regra de isValidSale) nas lojas ATIVAS + marketplace_enabled, ordenado globalmente por unidades DESC. Devolve jsonb com campos do produto + store_id + units + rank — NUNCA PII. Só produtos com units > 0 (a prateleira nunca mostra venda inexistente).';

-- O público (anon) precisa do resultado para servir /stores/*; o
-- authenticated também (mesma lógica em qualquer contexto de sessão).
revoke execute on function public.marketplace_products_by_sales(uuid[], integer) from public;
grant execute on function public.marketplace_products_by_sales(uuid[], integer) to anon;
grant execute on function public.marketplace_products_by_sales(uuid[], integer) to authenticated;
