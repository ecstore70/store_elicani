// Relativo com `.ts` (convenção dos módulos testáveis: o runner `node --test`
// não resolve o alias `@/`).
import { isValidCountry } from "../countries.ts";
import {
  MARKETPLACE_PAGE_SIZE,
  type MarketplaceContext,
  type MarketplaceFilters,
  type MarketplaceSort,
} from "./types.ts";

/**
 * Validação PURA dos parâmetros de busca do marketplace.
 *
 * As rotas usam FORMS GET nativos (zero JS obrigatório): tudo chega como
 * string cru da URL e é convertido AQUI, num único ponto testado — a
 * página nunca interpreta `searchParams` por conta própria. Regras:
 *
 *  • valor inválido → default (nunca erro, nunca exceção para o visitante);
 *  • preço aceita só número finito ≥ 0 (vírgula decimal vira ponto);
 *  • `q` é sanitizado contra a sintaxe do filtro `or=` do PostgREST
 *    (`, ( ) " ' * % _ \` quebrariam ou ampliariam o ilike) e truncado;
 *  • página ≥ 1 inteira; país só ISO alpha-2 conhecido.
 */

const SORTS: readonly MarketplaceSort[] = [
  "recommended",
  "newest",
  "price-asc",
  "price-desc",
];

/** Teto do texto de busca (URL curta, ilike barato — nada de ensaiar LLM). */
export const SEARCH_QUERY_MAX_LENGTH = 80;

/** Preço com teto sanatório: acima disso é erro de digitação, não catálogo. */
const PRICE_MAX = 1_000_000_000;

export function parseMarketplaceSort(value: unknown): MarketplaceSort {
  return SORTS.includes(value as MarketplaceSort)
    ? (value as MarketplaceSort)
    : "recommended";
}

/** Página 1-based; string não numérica ou < 1 cai para 1. */
export function parseMarketplacePage(value: unknown): number {
  const page = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(page) || page < 1) return 1;
  return Math.min(page, 10_000);
}

/**
 * Limite de preço: número finito ≥ 0 (aceita "12,50"), com teto.
 * Qualquer outra coisa → `null` (filtro ausente, não filtro quebrado).
 */
export function parsePriceBound(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const normalized = String(value).trim().replace(",", ".");
  const amount = Number(normalized);
  if (!Number.isFinite(amount) || amount < 0 || amount > PRICE_MAX) {
    return null;
  }
  return amount;
}

/**
 * Texto de busca limpo: espaços colapsados, caracteres de sintaxe do
 * PostgREST/ILIKE removidos, comprimento cortado. Vazio → `null`
 * (sem filtro de texto).
 */
export function sanitizeSearchQuery(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value
    // sintaxe do `or=` + curingas do ilike + aspas (injeção de filtro)
    .replace(/[,*()'`"%_\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, SEARCH_QUERY_MAX_LENGTH)
    .trim();
  return cleaned.length > 0 ? cleaned : null;
}

/** ISO alpha-2 conhecido (uppercase) ou `null`. */
export function parseCountryCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  return isValidCountry(code) ? code : null;
}

/** País + região/cidade (hoje: só país aplicável — ver `MarketplaceContext`). */
export function parseMarketplaceContext(
  value: unknown,
): MarketplaceContext {
  return {
    country: parseCountryCode(value),
    region: null,
    city: null,
  };
}

/** Filtros default — listagem "tudo, recomendado, página 1". */
export function emptyMarketplaceFilters(): MarketplaceFilters {
  return {
    categorySlug: null,
    storeSlug: null,
    q: null,
    context: parseMarketplaceContext(undefined),
    minPrice: null,
    maxPrice: null,
    sort: "recommended",
    page: 1,
  };
}

type RawSearchParams = Record<string, string | string[] | undefined>;

/** Lê o objeto cru do `searchParams` (Promise resolvida) em filtros validados. */
export function parseMarketplaceFilters(
  params: RawSearchParams,
): MarketplaceFilters {
  const raw = (key: string): string | undefined => {
    const value = params[key];
    return Array.isArray(value) ? value[0] : value;
  };

  const minPrice = parsePriceBound(raw("min"));
  const maxPrice = parsePriceBound(raw("max"));

  return {
    categorySlug: sanitizeSearchQuery(raw("category")) ?? null,
    storeSlug: sanitizeSearchQuery(raw("store")) ?? null,
    q: sanitizeSearchQuery(raw("q")),
    context: parseMarketplaceContext(raw("country")),
    // min > max seria um intervalo impossível: descarta os DOIS (nunca
    // devolve resultado surpreendente por "consertar" sozinho o pedido).
    minPrice: minPrice !== null && maxPrice !== null && minPrice > maxPrice
      ? null
      : minPrice,
    maxPrice: minPrice !== null && maxPrice !== null && minPrice > maxPrice
      ? null
      : maxPrice,
    sort: parseMarketplaceSort(raw("sort")),
    page: parseMarketplacePage(raw("page")),
  };
}

/**
 * Query string DOS LINKS (paginação, chips, "limpar filtro") — preserva os
 * filtros ativos via `overrides` e OMITE defaults (URL limpa: `?page=2`
 * em vez de `?category=&sort=recommended&page=2`).
 */
export function marketplaceQueryString(
  filters: MarketplaceFilters,
  overrides: Partial<MarketplaceFilters> = {},
): string {
  const merged: MarketplaceFilters = { ...filters, ...overrides };
  const params = new URLSearchParams();

  if (merged.categorySlug) params.set("category", merged.categorySlug);
  if (merged.storeSlug) params.set("store", merged.storeSlug);
  if (merged.q) params.set("q", merged.q);
  if (merged.context.country) params.set("country", merged.context.country);
  if (merged.minPrice !== null) params.set("min", String(merged.minPrice));
  if (merged.maxPrice !== null) params.set("max", String(merged.maxPrice));
  if (merged.sort !== "recommended") params.set("sort", merged.sort);
  if (merged.page > 1) params.set("page", String(merged.page));

  const query = params.toString();
  return query ? `?${query}` : "";
}

/** Total de páginas a partir do total de itens (mínimo 1). */
export function marketplacePageCount(total: number): number {
  return Math.max(1, Math.ceil(total / MARKETPLACE_PAGE_SIZE));
}
