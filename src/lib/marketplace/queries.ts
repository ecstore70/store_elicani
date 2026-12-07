import "server-only";

import { fetchAllPages } from "@/lib/sitemap/paginate";
import type { PublicStoreSummary } from "@/lib/stores/queries";
import { createPublicClient } from "@/lib/supabase/public";
import {
  aggregateMarketplaceCategories,
  countProductsByStore,
} from "./categories.ts";
import { parseMarketplaceSales } from "./sales.ts";
import {
  MARKETPLACE_PAGE_SIZE,
  MARKETPLACE_RAIL_LIMIT,
  MARKETPLACE_SALES_LIMIT,
  type MarketplaceCategory,
  type MarketplaceFilters,
  type MarketplaceProduct,
} from "./types.ts";

/**
 * Consultas PÚBLICAS do marketplace — cliente SEM SESSÃO (anon).
 *
 * Camada de agregação sobre as mesmas tabelas da vitrine (nenhuma tabela
 * nova): todo filtro parte das lojas ELEGÍVEIS (`listActivePublicStores`
 * = `is_active` + `marketplace_enabled`) e os produtos vêm de uma ÚNICA
 * query paginada — cada produto aparece uma vez, com o embed da loja de
 * origem (identidade preservada: o link do card é o URL canônico da
 * vitrine, não uma segunda emissão).
 *
 * Defesa em profundidade: o RLS público já esconde loja inativa; aqui o
 * `.in("store_id", elegíveis)` repete o filtro — nunca só UI. Erro de
 * query → exceção (convenção das queries públicas), nunca silêncio.
 */

/**
 * SELECT do card de produto — inclui o EMBED da loja de origem
 * (muitos-para-um via FK `store_id`; RLS público = só ativas passam).
 */
const MARKETPLACE_PRODUCT_SELECT =
  "id, store_id, category_id, name, description, price, promo_price, slug, image_url, image_presentation, is_featured, created_at, store:stores(name, slug, country, currency)";

/** Fatiamento dos `.in` — a URL do PostgREST não cresce sem limite. */
function chunkIds(ids: string[], size = 100): string[][] {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += size) {
    chunks.push(ids.slice(i, i + size));
  }
  return chunks;
}

/**
 * Lê TODAS as linhas de uma seção pequena (contagens/estatísticas),
 * paginando por `fetchAllPages` e fatiando os `.in` por lote de lojas —
 * imune ao clamp silencioso do PostgREST e a centenas de lojas.
 */
async function selectChunked<T>(
  storeIds: string[],
  read: (
    chunk: string[],
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const pages = await Promise.all(
    chunkIds(storeIds).map((chunk) =>
      fetchAllPages((from, to) => read(chunk, from, to)),
    ),
  );
  return pages.flat();
}

export type MarketplaceStats = {
  /** Produtos disponíveis por loja (cartão: "N produtos"). */
  storeCounts: Map<string, number>;
  /** Categorias agregadas por slug, só com produto disponível. */
  categories: MarketplaceCategory[];
};

/**
 * Estatísticas do diretório em UMA passagem lógica (2 queries paginadas):
 * categorias das lojas elegíveis + refs de produto (store_id,
 * category_id) → agregação PURA em TypeScript (`aggregateMarketplaceCategories`
 * / `countProductsByStore`) — sem tabela nova, sem RPC de contagem.
 *
 * `storeIds` vazio → estrutura vazia (sem query nenhuma).
 */
export async function getMarketplaceStats(
  storeIds: string[],
): Promise<MarketplaceStats> {
  if (storeIds.length === 0) {
    return { storeCounts: new Map(), categories: [] };
  }

  const supabase = createPublicClient();

  const [categories, productRefs] = await Promise.all([
    selectChunked(storeIds, (chunk, from, to) =>
      supabase
        .from("categories")
        .select("id, store_id, slug, name")
        .in("store_id", chunk)
        .eq("is_active", true)
        .order("id")
        .range(from, to),
    ),
    selectChunked(storeIds, (chunk, from, to) =>
      supabase
        .from("products")
        .select("store_id, category_id")
        .in("store_id", chunk)
        .eq("is_available", true)
        .order("id")
        .range(from, to),
    ),
  ]);

  return {
    storeCounts: countProductsByStore(productRefs),
    categories: aggregateMarketplaceCategories(categories, productRefs),
  };
}

export type MarketplaceListResult = {
  items: MarketplaceProduct[];
  /** Total EXATO para paginação (count "exact" da mesma query). */
  total: number;
  pageCount: number;
};

function emptyResult(): MarketplaceListResult {
  return { items: [], total: 0, pageCount: 1 };
}

/**
 * Listagem filtrada/paginada do marketplace — a ÚNICA fonte de
 * `/stores/products`, `/stores/categories/[slug]` e `/stores/search`.
 *
 * Filtros já validados (`parseMarketplaceFilters`). Aplicação por ordem:
 *  1. loja explícita (`?store=`) → recorta as elegíveis; slug sem loja
 *     elegível → resultado vazio (nunca vaza loja ineligível);
 *  2. país (`?country=`) → recorta pelo ISO real de `stores.country`
 *     (interface de localização preparada — SEM geo-ranking);
 *  3. categoria → resolve os IDs daquele slug entre as lojas-alvo (slug
 *     inexistente/sem produto → vazio);
 *  4. faixa de preço sobre `price` (coluna base — a promoção aparece no
 *     card, mas ordenar/filtrar por ela mudaria de valor a cada toggle);
 *  5. texto livre (busca) → ilike em nome/descrição com `q` já sanitizado;
 *  6. ordenação determinística + `range` da página (count exato junto).
 *
 * `stores` já vem carregado pela página (é o mesmo dado do cabeçalho/
 * filtros) — aqui só se lê dele, nenhuma query extra de loja.
 */
export async function listMarketplaceProducts(
  stores: PublicStoreSummary[],
  filters: MarketplaceFilters,
): Promise<MarketplaceListResult> {
  let targets = stores;
  if (filters.storeSlug) {
    targets = targets.filter((store) => store.slug === filters.storeSlug);
  }
  if (filters.context.country) {
    const country = filters.context.country;
    targets = targets.filter((store) => store.country === country);
  }

  const storeIds = targets.map((store) => store.id);
  if (storeIds.length === 0) return emptyResult();

  const supabase = createPublicClient();

  // Categoria → IDs reais entre as lojas-alvo (o slug é agregado, os
  // `categories` são por loja).
  let categoryIds: string[] | null = null;
  if (filters.categorySlug) {
    const { data, error } = await supabase
      .from("categories")
      .select("id")
      .in("store_id", storeIds)
      .eq("slug", filters.categorySlug)
      .eq("is_active", true);

    if (error) {
      throw new Error(
        `Failed to resolve marketplace category: ${error.message}`,
      );
    }
    categoryIds = (data ?? []).map((row) => row.id);
    if (categoryIds.length === 0) return emptyResult();
  }

  let query = supabase
    .from("products")
    .select(MARKETPLACE_PRODUCT_SELECT, { count: "exact" })
    .in("store_id", storeIds)
    .eq("is_available", true);

  if (categoryIds) query = query.in("category_id", categoryIds);
  if (filters.minPrice !== null) query = query.gte("price", filters.minPrice);
  if (filters.maxPrice !== null) query = query.lte("price", filters.maxPrice);
  if (filters.q) {
    const q = filters.q;
    query = query.or(`name.ilike.%${q}%,description.ilike.%${q}%`);
  }

  switch (filters.sort) {
    case "newest":
      query = query
        .order("created_at", { ascending: false })
        .order("id", { ascending: false });
      break;
    case "price-asc":
      query = query
        .order("price", { ascending: true })
        .order("id", { ascending: false });
      break;
    case "price-desc":
      query = query
        .order("price", { ascending: false })
        .order("id", { ascending: false });
      break;
    default:
      // "recomendado" = merchandising honesto: destaque do comerciante →
      // mais recente → id (sem algoritmo de relevância inventado).
      query = query
        .order("is_featured", { ascending: false })
        .order("created_at", { ascending: false })
        .order("id", { ascending: false });
  }

  const from = (filters.page - 1) * MARKETPLACE_PAGE_SIZE;
  query = query.range(from, from + MARKETPLACE_PAGE_SIZE - 1);

  const { data, error, count } = await query;
  if (error) {
    throw new Error(`Failed to list marketplace products: ${error.message}`);
  }

  const items = (data ?? []) as MarketplaceProduct[];
  const total = count ?? items.length;
  return {
    items,
    total,
    pageCount: Math.max(1, Math.ceil(total / MARKETPLACE_PAGE_SIZE)),
  };
}

/**
 * Prateleira "mais vendidos" — ranking GLOBAL do RPC
 * `marketplace_products_by_sales` (unidades reais, gate `units > 0`).
 *
 * O RPC não embute a loja: join com as elegíveis + descarte de órfão
 * (consistência total — nunca card sem loja de origem). Loja sem venda
 * válida simplesmente não tem item aqui (a seção some se vazia).
 */
export async function listMarketplaceBestSellers(
  stores: PublicStoreSummary[],
  limit: number = MARKETPLACE_SALES_LIMIT,
): Promise<MarketplaceProduct[]> {
  if (stores.length === 0) return [];

  const supabase = createPublicClient();
  const { data, error } = await supabase.rpc("marketplace_products_by_sales", {
    p_store_ids: stores.map((store) => store.id),
    p_limit: limit,
  });
  if (error) {
    throw new Error(
      `Failed to load marketplace sales ranking: ${error.message}`,
    );
  }

  const storeById = new Map(stores.map((store) => [store.id, store]));
  const joined: MarketplaceProduct[] = [];
  for (const product of parseMarketplaceSales(data)) {
    const store = storeById.get(product.store_id);
    if (!store) continue; // loja saiu do marketplace entre query e parse
    joined.push({
      ...product,
      store: {
        name: store.name,
        slug: store.slug,
        country: store.country,
        currency: store.currency,
      },
    });
  }
  return joined;
}

/** Lista genérica das prateleiras da home (destaque / novos). */
async function listRailProducts(
  storeIds: string[],
  options: { featured: boolean; limit: number },
): Promise<MarketplaceProduct[]> {
  if (storeIds.length === 0) return [];

  const supabase = createPublicClient();
  let query = supabase
    .from("products")
    .select(MARKETPLACE_PRODUCT_SELECT)
    .in("store_id", storeIds)
    .eq("is_available", true)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(options.limit);

  if (options.featured) query = query.eq("is_featured", true);

  const { data, error } = await query;
  if (error) {
    throw new Error(`Failed to list marketplace rail: ${error.message}`);
  }
  return (data ?? []) as MarketplaceProduct[];
}

/** Em destaque (marcação real do comerciante) — ordem: mais recente. */
export function listMarketplaceFeatured(
  stores: PublicStoreSummary[],
  limit: number = MARKETPLACE_RAIL_LIMIT,
): Promise<MarketplaceProduct[]> {
  return listRailProducts(
    stores.map((store) => store.id),
    { featured: true, limit },
  );
}

/** Novos — ordem: data de criação DESC (dado real de coluna). */
export function listMarketplaceNewest(
  stores: PublicStoreSummary[],
  limit: number = MARKETPLACE_RAIL_LIMIT,
): Promise<MarketplaceProduct[]> {
  return listRailProducts(
    stores.map((store) => store.id),
    { featured: false, limit },
  );
}

/**
 * Lojas cujo NOME casa com o texto da busca (seção "Lojas" dos
 * resultados). Filtros redundantes com o RLS (defesa em profundidade,
 * igual às demais queries públicas).
 */
export async function searchMarketplaceStores(
  stores: PublicStoreSummary[],
  q: string,
): Promise<PublicStoreSummary[]> {
  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("stores")
    .select("id, name, slug, description, logo_url, banner_url, country, currency")
    .in(
      "id",
      stores.map((store) => store.id),
    )
    .eq("is_active", true)
    .eq("marketplace_enabled", true)
    .or(`name.ilike.%${q}%`)
    .order("name", { ascending: true })
    .limit(8);

  if (error) {
    throw new Error(`Failed to search marketplace stores: ${error.message}`);
  }
  return (data ?? []) as PublicStoreSummary[];
}
