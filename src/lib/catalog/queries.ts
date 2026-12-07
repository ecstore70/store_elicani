import "server-only";

import { createPublicClient } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";
import { normalizeImagePresentation } from "./image-presentation";
import type { MediaItemInput } from "./media";
import type { PageBlockInput, PageBlockType } from "./page-blocks";
import type {
  PublicCategory,
  PublicMediaItem,
  PublicPageBlock,
  PublicProduct,
  StoreCatalog,
} from "./types";

/**
 * Consultas PÚBLICAS do catálogo — usadas pela vitrine com o cliente SEM
 * SESSÃO (papel `anon`). O RLS público devolve produtos/categorias apenas
 * de lojas ATIVAS; campos são selecionados explicitamente (nada de "*").
 */
const PRODUCT_PUBLIC_FIELDS =
  "id, category_id, name, description, price, promo_price, slug, image_url, image_presentation, is_available, is_featured, sort_order";

const CATEGORY_PUBLIC_FIELDS = "id, name, slug, sort_order, is_active";

/** Catálogo completo de uma loja ativa, ordenado pelo comerciante. */
export async function getPublicCatalog(storeId: string): Promise<StoreCatalog> {
  const supabase = createPublicClient();

  const [productsResult, categoriesResult] = await Promise.all([
    supabase
      .from("products")
      .select(PRODUCT_PUBLIC_FIELDS)
      .eq("store_id", storeId)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("categories")
      .select(CATEGORY_PUBLIC_FIELDS)
      .eq("store_id", storeId)
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  if (productsResult.error) {
    throw new Error(`Failed to load products: ${productsResult.error.message}`);
  }
  if (categoriesResult.error) {
    throw new Error(
      `Failed to load categories: ${categoriesResult.error.message}`,
    );
  }

  return {
    products: (productsResult.data ?? []) as PublicProduct[],
    categories: (categoriesResult.data ?? []) as PublicCategory[],
  };
}

/** Produtos por loja mostrados no diretório público (/stores). */
export const SHOWCASE_PRODUCTS_PER_STORE = 5;

/** Origem da seleção — a prioridade do diretório, na ordem da enum. */
export type ShowcaseSource = "sales" | "featured" | "fallback";

/**
 * Produto do diretório /stores — o MESMO registro público da vitrine,
 * com a moeda da loja embutida (a única coisa que o card precisa formatar
 * preço que não vem na linha de `products`).
 */
export type ShowcaseProduct = PublicProduct & {
  store_id: string;
  store: { currency: string };
};

/** Escolha final por loja: o que mostrar e de QUEM veio a escolha. */
export type ShowcaseSelection = {
  products: ShowcaseProduct[];
  source: ShowcaseSource;
};

/**
 * Teto de linhas por consulta = lojas pedidas × o máximo exibível por
 * loja. Mantém o payload proporcional ao que a página mostra, mesmo com
 * centenas de lojas no diretório.
 */
function showcaseLimit(storeIds: string[]): number {
  return storeIds.length * SHOWCASE_PRODUCTS_PER_STORE;
}

/** Fatiamento dos `.in` — a URL do PostgREST não cresce sem limite. */
function chunkIds(storeIds: string[], size: number): string[][] {
  const chunks: string[][] = [];
  for (let i = 0; i < storeIds.length; i += size) {
    chunks.push(storeIds.slice(i, i + size));
  }
  return chunks;
}

/**
 * Parser fail-closed do payload do RPC `showcase_products_by_sales`
 * (mesma disciplina do `parseOrderTracking`): contrato quebrado ou linha
 * malformada → a linha é DESCARTADA — nunca se renderiza pela metade o
 * que a base não confirmou.
 */
function parseSalesSelection(raw: unknown): Map<string, ShowcaseProduct[]> {
  const rows: {
    storeId: string;
    rank: number;
    product: ShowcaseProduct;
  }[] = [];

  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (typeof entry !== "object" || entry === null) continue;
      const row = entry as Record<string, unknown>;

      const storeId =
        typeof row.store_id === "string" ? row.store_id : null;
      const id = typeof row.id === "string" ? row.id : null;
      const name =
        typeof row.name === "string" && row.name.length > 0
          ? row.name
          : null;
      const currency =
        typeof row.currency === "string" && row.currency.length > 0
          ? row.currency
          : null;
      const rank =
        typeof row.rank === "number" &&
        Number.isInteger(row.rank) &&
        row.rank > 0
          ? row.rank
          : null;
      const price =
        typeof row.price === "number" && Number.isFinite(row.price)
          ? row.price
          : null;
      const promoPrice = row.promo_price;
      const slug = row.slug;
      const imageUrl = row.image_url;
      // Modo de apresentação é INTERFACE (nunca gate de renderização):
      // payload legado/sem o campo → `auto`, linha continua renderizável.
      const imagePresentation = normalizeImagePresentation(
        row.image_presentation,
      );
      const categoryId = row.category_id;
      const description = row.description;
      const isFeatured = row.is_featured;
      const sortOrder = row.sort_order;

      const valid =
        storeId !== null &&
        id !== null &&
        name !== null &&
        currency !== null &&
        rank !== null &&
        price !== null &&
        (promoPrice === null || typeof promoPrice === "number") &&
        (slug === null || typeof slug === "string") &&
        (imageUrl === null || typeof imageUrl === "string") &&
        (categoryId === null || typeof categoryId === "string") &&
        (description === null || typeof description === "string") &&
        typeof isFeatured === "boolean" &&
        row.is_available === true &&
        typeof sortOrder === "number";
      if (!valid) continue;

      rows.push({
        storeId,
        rank,
        product: {
          store_id: storeId,
          id,
          name,
          price,
          promo_price: promoPrice as number | null,
          slug: slug as string | null,
          image_url: imageUrl as string | null,
          image_presentation: imagePresentation,
          category_id: categoryId as string | null,
          description: description as string | null,
          is_featured: isFeatured as boolean,
          is_available: true,
          sort_order: sortOrder as number,
          store: { currency },
        },
      });
    }
  }

  rows.sort((a, b) =>
    a.storeId === b.storeId
      ? a.rank - b.rank
      : a.storeId < b.storeId
        ? -1
        : 1,
  );

  const grouped = new Map<string, ShowcaseProduct[]>();
  for (const row of rows) {
    const list = grouped.get(row.storeId) ?? [];
    if (list.length >= SHOWCASE_PRODUCTS_PER_STORE) continue;
    list.push(row.product);
    grouped.set(row.storeId, list);
  }
  return grouped;
}

/** Agrupa o resultado de um lote de `.in` na seleção (fonte dada). */
function collectProducts(
  selections: Map<string, ShowcaseSelection>,
  results: ReadonlyArray<{ data: unknown; error: { message: string } | null }>,
  source: ShowcaseSource,
): void {
  for (const result of results) {
    if (result.error) {
      throw new Error(
        `Failed to load showcase products: ${result.error.message}`,
      );
    }
    const byStore = new Map<string, ShowcaseProduct[]>();
    for (const product of (result.data ?? []) as unknown as ShowcaseProduct[]) {
      const list = byStore.get(product.store_id) ?? [];
      if (list.length >= SHOWCASE_PRODUCTS_PER_STORE) continue;
      list.push(product);
      byStore.set(product.store_id, list);
    }
    for (const [storeId, products] of byStore) {
      selections.set(storeId, { products, source });
    }
  }
}

/**
 * Seleção de vitrine do diretório público `/stores` — PRIORIDADES por
 * loja, sem N+1 (no máximo 3 passagens + lotes de `.in`):
 *
 *  1. VENDAS REAIS — o RPC `showcase_products_by_sales` (agregação numa
 *     única passagem, mesma regra `isValidSale` de
 *     `reports/aggregate.ts` escrita no SQL) devolve os produtos
 *     disponíveis ranqueados POR LOJA por unidades vendidas; loja sem
 *     venda válida nem aparece no retorno (o gate é no banco);
 *  2. DESTAQUE — para as lojas restantes, o que o comerciante marcou
 *     (`is_featured`), na ordenação do próprio catálogo;
 *  3. FALLBACK — para as lojas ainda sem nada, os primeiros produtos
 *     disponíveis (ordem do comerciante). NUNCA inventa produto.
 *
 *  • por loja no máximo `SHOWCASE_PRODUCTS_PER_STORE` itens;
 *  • cliente SEM sessão (anon): o RLS público só devolve produtos de
 *    lojas ATIVAS — os filtros `.in("store_id", ...)` são redundância de
 *    propósito; os `.in` vêm fatiados porque a URL do PostgREST não
 *    cresce sem limite com centenas de uuids (Kong/nginx limitam a linha
 *    de pedido) — o RPC, em POST com corpo JSON, não tem esse problema.
 */
export async function listShowcaseSelectionByStore(
  storeIds: string[],
): Promise<Map<string, ShowcaseSelection>> {
  const selections = new Map<string, ShowcaseSelection>();
  if (storeIds.length === 0) {
    return selections;
  }

  const supabase = createPublicClient();

  // ── Prioridade 1 — vendas reais (UMA passagem para todas as lojas) ──
  const { data: salesData, error: salesError } = await supabase.rpc(
    "showcase_products_by_sales",
    { p_store_ids: storeIds, p_limit: SHOWCASE_PRODUCTS_PER_STORE },
  );
  if (salesError) {
    throw new Error(
      `Failed to load showcase sales ranking: ${salesError.message}`,
    );
  }
  for (const [storeId, products] of parseSalesSelection(salesData)) {
    selections.set(storeId, { products, source: "sales" });
  }

  const fields = `store_id, ${PRODUCT_PUBLIC_FIELDS}, store:stores(currency)`;

  // ── Prioridade 2 — destaque do comerciante (só lojas sem venda) ──────
  const missing = storeIds.filter((id) => !selections.has(id));
  if (missing.length > 0) {
    const results = await Promise.all(
      chunkIds(missing, 100).map((ids) =>
        supabase
          .from("products")
          .select(fields)
          .in("store_id", ids)
          .eq("is_featured", true)
          .eq("is_available", true)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: false })
          .limit(showcaseLimit(ids)),
      ),
    );
    collectProducts(selections, results, "featured");
  }

  // ── Prioridade 3 — fallback: primeiros produtos do comerciante ───────
  const pending = storeIds.filter((id) => !selections.has(id));
  if (pending.length > 0) {
    const results = await Promise.all(
      chunkIds(pending, 100).map((ids) =>
        supabase
          .from("products")
          .select(fields)
          .in("store_id", ids)
          .eq("is_available", true)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: true })
          .limit(showcaseLimit(ids)),
      ),
    );
    collectProducts(selections, results, "fallback");
  }

  return selections;
}

/**
 * Consultas do PRÓPRIO catálogo — sempre com `.eq("store_id", ...)` por
 * defesa em profundidade; o RLS já restringe às lojas do lojista.
 */
export async function listCategoriesForOwner(
  storeId: string,
): Promise<PublicCategory[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("categories")
    .select("id, name, sort_order, is_active")
    .eq("store_id", storeId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(`Failed to load categories: ${error.message}`);
  }

  return (data ?? []) as PublicCategory[];
}

/** Categorias incluindo o campo de loja — usado pelo form de produto. */
export async function listCategoriesWithStoreForOwner(
  storeId: string,
): Promise<{ id: string; name: string }[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("categories")
    .select("id, name")
    .eq("store_id", storeId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(`Failed to load categories: ${error.message}`);
  }

  return data ?? [];
}

export async function listProductsForOwner(storeId: string): Promise<PublicProduct[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_PUBLIC_FIELDS)
    .eq("store_id", storeId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(`Failed to load products: ${error.message}`);
  }

  return (data ?? []) as PublicProduct[];
}

/** Um produto da própria loja (para edição). `null` se não existir. */
export async function getProductForOwner(
  storeId: string,
  productId: string,
): Promise<PublicProduct | null> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_PUBLIC_FIELDS)
    .eq("store_id", storeId)
    .eq("id", productId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load product: ${error.message}`);
  }

  return data as PublicProduct | null;
}

// ── galeria de mídia ──────────────────────────────────────────────────────

const MEDIA_PUBLIC_FIELDS = "media_type, source_url, display_order";

/** Galeria do produto da PRÓPRIA loja (edição), em ordem de exibição. */
export async function listMediaForOwner(
  storeId: string,
  productId: string,
): Promise<MediaItemInput[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("product_media")
    .select("id, media_type, source_url, display_order")
    .eq("store_id", storeId)
    .eq("product_id", productId)
    .order("display_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(`Failed to load media: ${error.message}`);
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    type: row.media_type as MediaItemInput["type"],
    url: row.source_url,
  }));
}

/**
 * Galeria PÚBLICA de um produto — cliente `anon`; o RLS público só devolve
 * mídias de lojas ATIVAS. Ordenação igual à da vitrine (ordem do lojista).
 */
export async function getPublicProductMedia(
  productId: string,
): Promise<PublicMediaItem[]> {
  const supabase = createPublicClient();

  const { data, error } = await supabase
    .from("product_media")
    .select(MEDIA_PUBLIC_FIELDS)
    .eq("product_id", productId)
    .order("display_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(`Failed to load media: ${error.message}`);
  }

  return (data ?? []).map((row) => ({
    type: row.media_type as PublicMediaItem["type"],
    url: row.source_url,
  }));
}

// ── blocos de conteúdo da página do produto ─────────────────────────────────

/**
 * Blocos do produto da PRÓPRIA loja (edição), na sequência do comerciante.
 */
export async function listPageBlocksForOwner(
  storeId: string,
  productId: string,
): Promise<PageBlockInput[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("product_page_blocks")
    .select("id, type, content, media_url, caption, alt_text, sort_order")
    .eq("store_id", storeId)
    .eq("product_id", productId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(`Failed to load page blocks: ${error.message}`);
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    type: row.type as PageBlockType,
    content: row.content ?? undefined,
    media_url: row.media_url ?? undefined,
    caption: row.caption ?? undefined,
    alt_text: row.alt_text ?? undefined,
  }));
}

/**
 * Blocos PÚBLICOS do produto — cliente `anon`; o RLS público só devolve
 * blocos de produtos de lojas ATIVAS. A sequência é a do comerciante
 * (sort_order) — nenhum id nem tenant trafega para a vitrine.
 */
export async function getPublicProductBlocks(
  productId: string,
): Promise<PublicPageBlock[]> {
  const supabase = createPublicClient();

  const { data, error } = await supabase
    .from("product_page_blocks")
    .select("type, content, media_url, caption, alt_text, sort_order")
    .eq("product_id", productId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(`Failed to load page blocks: ${error.message}`);
  }

  return (data ?? []).map((row) => ({
    type: row.type as PageBlockType,
    content: row.content,
    media_url: row.media_url,
    caption: row.caption,
    alt_text: row.alt_text,
  }));
}
