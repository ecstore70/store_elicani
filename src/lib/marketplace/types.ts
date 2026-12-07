import type { Database } from "@/lib/database.types";

/**
 * Modelo de dados do MARKETPLACE (agregação `/stores/*`).
 *
 * Princípios (Fase 2 da proposta):
 *  • PRODUTO SEMPRE COM IDENTIDADE DE ORIGEM: cada item carrega a loja de
 *    origem (`store: { name, slug, country }`, embed do PostgREST) e é
 *    linkado pela MESMA URL canônica da vitrine (`productCanonicalUrl`) —
 *    o marketplace agrega, nunca re-emite nem duplica produto;
 *  • DADO REAL SÓ: preço/promo/desconto/destaque/vendidos nascem de
 *    coluna ou de RPC com whitelist de venda válida. Sem rating, sem
 *    review, sem "mais popular" inventado;
 *  • Localização é INTERFACE preparada (`MarketplaceContext`) — sem motor
 *    de geo-ranking nesta fase.
 */

type ProductRow = Database["public"]["Tables"]["products"]["Row"];

/** Produto do marketplace — campos públicos + loja de origem (embed). */
export type MarketplaceProduct = Pick<
  ProductRow,
  | "id"
  | "store_id"
  | "category_id"
  | "name"
  | "description"
  | "price"
  | "promo_price"
  | "slug"
  | "image_url"
  | "image_presentation"
  | "is_featured"
  | "created_at"
> & {
  /**
   * Loja de origem (embed `store:stores(...)`, RLS = só ativas). O card
   * liga o produto para o URL canônico DA LOJA e a loja para
   * `storePublicUrl` — a identidade do catálogo de origem fica intacta.
   * `currency` formata o preço no padrão DA LOJA (nunca da plataforma).
   */
  store: { name: string; slug: string; country: string | null; currency: string } | null;
  /**
   * Unidades vendidas — SÓ no ranking do RPC
   * `marketplace_products_by_sales` (dado real, gate `units > 0`).
   * Ausente nas listagens comuns; a UI só rotula "vendido(s)" com ele.
   */
  units?: number;
};

/** Categoria agregada por slug entre lojas do marketplace. */
export type MarketplaceCategory = {
  /** Slug público agregado — URL `/stores/categories/{slug}` (indexável). */
  slug: string;
  /** Nome mais frequente entre as lojas que usam este slug (determinístico). */
  name: string;
  /** Produtos disponíveis deste slug em qualquer loja elegível. */
  product_count: number;
  /** Lojas elegíveis com ao menos 1 produto deste slug. */
  store_count: number;
};

/**
 * Ordenações EXPOSTAS — só o que o dado real sustenta:
 *  • `recommended` = destaque do comerciante → mais recente (ordem de
 *    merchandising determinística, sem algoritmo inventado);
 *  • `newest` = data de criação;
 *  • `price-asc` / `price-desc` = preço base (promoção aparece no card,
 *    mas o filtro/ordem usa `price` — coluna estável e honesta).
 * Sem "popular" por clique: não há dado de clique nesta fase.
 */
export type MarketplaceSort = "recommended" | "newest" | "price-asc" | "price-desc";

/**
 * Interface PREPARADA de localização — hoje só `country` é aplicado
 * (ISO alpha-2 real de `stores.country`). `region`/`city` ficam
 * declarados para quando existir dado correspondente: NENHUM filtro de
 * distância/geolocalização é aplicado nesta fase (sem motor de
 * geo-ranking — regra explícita do escopo).
 */
export type MarketplaceContext = {
  country: string | null;
  region: string | null;
  city: string | null;
};

/** Filtros já validados das rotas do marketplace (vindos de GET nativo). */
export type MarketplaceFilters = {
  /** Categoria agregada por slug (`/stores/categories/{slug}` + `?category=`). */
  categorySlug: string | null;
  /** Loja de origem por slug (`?store=`) — resolve contra as elegíveis. */
  storeSlug: string | null;
  /** Texto livre já sanitizado (busca ilike em nome/descrição). */
  q: string | null;
  context: MarketplaceContext;
  minPrice: number | null;
  maxPrice: number | null;
  sort: MarketplaceSort;
  page: number;
};

/** Página da listagem: 2 colunas no mobile → 24 (12 linhas) é denso sem ser caótico. */
export const MARKETPLACE_PAGE_SIZE = 24;

/** Teto de itens das prateleiras da home (rails curtos, scroll horizontal). */
export const MARKETPLACE_RAIL_LIMIT = 12;

/** Limite do RPC (clampado também dentro da função SQL: 1..20). */
export const MARKETPLACE_SALES_LIMIT = 12;
