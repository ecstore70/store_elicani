-- =============================================================================
-- Elicani — Seleção de produtos do diretório público (/stores)
-- -----------------------------------------------------------------------------
-- Adiciona:
--   • função showcase_products_by_sales(p_store_ids uuid[], p_limit integer)
--     → jsonb (array) com os produtos escolhidos por DESEMPENHO DE VENDA
--
-- Por que existe: o RLS de SELECT de `orders`/`order_items` é do DONO da
-- loja — o visitante anónimo da página /stores não pode ler compras. A
-- seleção priorizada do diretório (1. vendas reais → 2. destaque do
-- comerciante → 3. fallback) precisa do ranking por loja SEM expor PII: a
-- função devolve apenas campos do produto + store_id + rank — nunca
-- cliente, encomenda, totais ou quantidades agregadas.
--
-- Regra de venda VÁLIDA = a MESMA whitelist de `isValidSale`
-- (src/lib/reports/aggregate.ts): pending | confirmed | completed —
-- `cancelled` e estados desconhecidos NÃO contam. A paridade entre esta
-- lista e o TypeScript é TRAVADA por teste
-- (src/lib/catalog/showcase-selection.test.ts).
--
-- SECURITY DEFINER (dono postgres, fora do RLS) — mesmo motivo da
-- `order_public_status`. Como o definidor ignora RLS, os filtros de loja
-- ATIVA e de produto DISPONÍVEL estão DENTRO da função (obrigatórios).
--
-- Desempenho: UMA única passagem para todas as lojas pedidas (sem N+1),
-- com `row_number()` por loja sobre os candidatos; os índices existentes
-- `order_items_store_product_idx` e `orders_store_status_idx` cobrem a
-- agregação (nenhum índice novo). Idempotente: re-executar é seguro.
-- Aplicação:  npm run db:push
-- =============================================================================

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
  'Seleção priorizada do diretório /stores: ranqueia por loja os produtos disponíveis por unidades vendidas (vendas válidas: pending|confirmed|completed — mesma regra de isValidSale), só para lojas ATIVAS com venda válida. Devolve jsonb com campos do produto + store_id + rank — NUNCA PII. Gate: lojas sem venda não aparecem (caem para destaque/fallback em TS).';

-- O público (anon) precisa do resultado para servir a página /stores; o
-- authenticated também (mesma lógica em qualquer contexto de sessão).
revoke execute on function public.showcase_products_by_sales(uuid[], integer) from public;
grant execute on function public.showcase_products_by_sales(uuid[], integer) to anon;
grant execute on function public.showcase_products_by_sales(uuid[], integer) to authenticated;
