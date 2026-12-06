import type { MarketplaceCategory } from "./types.ts";

/**
 * Agregação PURA de categorias entre lojas do marketplace.
 *
 * Categorias são POR LOJA (`UNIQUE(store_id, slug)`) — o marketplace
 * precisa de uma visão global SEM criar tabela nova: agrupa por `slug`
 * (o mesmo slug em duas lojas é UMA categoria no diretório) e calcula
 * contagens a partir dos produtos reais.
 *
 * Regras (todas determinísticas — mesmos dados → mesma saída):
 *  • categoria SEM slug público não gera URL → fora do índice (os
 *    produtos dela continuam nas listagens; só não têm página própria);
 *  • nome = o mais frequente entre as lojas; empate → ordem lexicográfica;
 *  • `product_count` = produtos DISPONÍVEIS com aquele `category_id`
 *    (chips só com o que tem o que mostrar — zero produtos sai fora);
 *  • `store_count` = lojas que têm ao menos UM produto na categoria
 *    (oferta real, não mera existência de categoria vazia);
 *  • ordenação: contagem DESC → nome ASC (relevância real, estável).
 */

export type CategoryInput = {
  id: string;
  store_id: string;
  slug: string | null;
  name: string;
};

export type ProductRef = {
  store_id: string;
  category_id: string | null;
};

export function aggregateMarketplaceCategories(
  categories: CategoryInput[],
  products: ProductRef[],
): MarketplaceCategory[] {
  // slug → estado acumulado
  const bySlug = new Map<
    string,
    {
      names: Map<string, number>;
      categoryIds: Set<string>;
    }
  >();
  const categorySlugById = new Map<string, string>();

  for (const category of categories) {
    if (!category.slug) continue; // sem slug → sem URL de marketplace
    categorySlugById.set(category.id, category.slug);

    let entry = bySlug.get(category.slug);
    if (!entry) {
      entry = { names: new Map(), categoryIds: new Set() };
      bySlug.set(category.slug, entry);
    }
    entry.categoryIds.add(category.id);
    entry.names.set(category.name, (entry.names.get(category.name) ?? 0) + 1);
  }

  // Contagens vindas dos produtos reais (dispponíveis, lojas elegíveis).
  const productCount = new Map<string, number>();
  const storeIdsBySlug = new Map<string, Set<string>>();
  for (const product of products) {
    if (!product.category_id) continue;
    const slug = categorySlugById.get(product.category_id);
    if (!slug) continue;
    productCount.set(slug, (productCount.get(slug) ?? 0) + 1);
    let stores = storeIdsBySlug.get(slug);
    if (!stores) {
      stores = new Set();
      storeIdsBySlug.set(slug, stores);
    }
    stores.add(product.store_id);
  }

  const result: MarketplaceCategory[] = [];
  for (const [slug, entry] of bySlug) {
    const count = productCount.get(slug) ?? 0;
    if (count === 0) continue; // categoria sem produto não vira chip

    // Nome mais frequente; empate → menor nome (lexicográfico estável).
    let bestName = "";
    let bestCount = -1;
    for (const [name, occurrences] of [...entry.names].sort((a, b) =>
      a[0].localeCompare(b[0]),
    )) {
      if (occurrences > bestCount) {
        bestName = name;
        bestCount = occurrences;
      }
    }

    result.push({
      slug,
      name: bestName,
      product_count: count,
      store_count: storeIdsBySlug.get(slug)?.size ?? 0,
    });
  }

  result.sort(
    (a, b) =>
      b.product_count - a.product_count || a.name.localeCompare(b.name),
  );
  return result;
}

/**
 * Contagem de produtos disponíveis POR LOJA (cartões do diretório:
 * "N produtos"). Entrada = refs já restritas às lojas elegíveis.
 */
export function countProductsByStore(
  products: ProductRef[],
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const product of products) {
    counts.set(product.store_id, (counts.get(product.store_id) ?? 0) + 1);
  }
  return counts;
}
