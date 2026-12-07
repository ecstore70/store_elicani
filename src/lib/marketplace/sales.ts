import { normalizeImagePresentation } from "../catalog/image-presentation.ts";
import type { MarketplaceProduct } from "./types.ts";

/**
 * Parser fail-closed do payload do RPC `marketplace_products_by_sales`
 * (mesma disciplina do `parseSalesSelection` do diretório): contrato
 * quebrado ou linha malformada → a linha é DESCARTADA — nunca se
 * renderiza pela metade o que a base não confirmou.
 *
 * O RPC devolve os campos do produto + `store_id` + `units` + `rank`;
 * NÃO devolve a loja embutida (não é relationship, é JSON montado) — o
 * chamador faz o join com a lista de lojas elegíveis e descarta item
 * cuja loja não esteja presente (consistência total, sem card órfão).
 *
 * `store` nasce `null` aqui por isso — é preenchido só no join.
 */

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function readString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function readNullableString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return typeof value === "string" && value.length > 0 ? value : null;
}

function readPrice(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null;
}

export function parseMarketplaceSales(raw: unknown): MarketplaceProduct[] {
  if (!Array.isArray(raw)) return [];

  const products: MarketplaceProduct[] = [];
  for (const entry of raw) {
    const row = asRecord(entry);
    if (!row) continue;

    const id = readString(row.id);
    const storeId = readString(row.store_id);
    const name = readString(row.name);
    const price = readPrice(row.price);
    const units = readPrice(row.units);
    const createdAt = readString(row.created_at);

    // Obrigatórios: sem eles o item não é renderizável honestamente.
    if (!id || !storeId || !name || price === null || !createdAt) continue;
    // Gate de verdade: a prateleira "mais vendidos" só existe com dado.
    if (units === null || units <= 0) continue;

    const promoPrice = readPrice(row.promo_price);
    const isFeatured = row.is_featured === true;

    products.push({
      id,
      store_id: storeId,
      category_id: readNullableString(row.category_id),
      name,
      description: readNullableString(row.description),
      price,
      promo_price: promoPrice,
      slug: readNullableString(row.slug),
      image_url: readNullableString(row.image_url),
      // Interface, não gate: payload sem o campo → `auto` (nunca descarta
      // produto por causa de como a imagem seria EXIBIDA).
      image_presentation: normalizeImagePresentation(row.image_presentation),
      is_featured: isFeatured,
      created_at: createdAt,
      store: null, // join pelo chamador (o RPC não embute a loja)
      units: Math.round(units),
    });
  }

  // `rank` do RPC é a ordem do agregador — preserva se veio, senão o
  // payload não é reordenado aqui (a função SQL já devolve ordenado).
  return products;
}
