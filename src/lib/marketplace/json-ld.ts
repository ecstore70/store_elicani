import { getMarketingUrl } from "@/lib/env";

/**
 * JSON-LD das rotas NOVAS do marketplace — só tipos com itens REAIS na
 * página (regra de ouro do `JsonLd`):
 *
 *  • `BreadcrumbList` = exatamente as migas desenhadas no componente
 *    `Breadcrumbs` (mesmos nomes, mesmos destinos, todas com URL real);
 *  • `ItemList` = os produtos VISÍVEIS na página (URL canônica de cada
 *    um, na loja de origem — mesma fórmula do sitemap).
 *
 * A home `/stores` fica SEM JSON-LD (contrato existente "structured
 * data só onde é real" permanece intacto); nada de WebSite/AggregateRating
 * inventado em lugar nenhum.
 */

function absolute(path: string): string {
  const base = getMarketingUrl().replace(/\/+$/, "");
  return `${base}${path}`;
}

export type BreadcrumbJsonLdInput = {
  /** Nome exibido na migalha. */
  name: string;
  /** Caminho no host de marketing (a página atual também tem caminho). */
  path: string;
};

export function marketplaceBreadcrumbJsonLd(
  items: BreadcrumbJsonLdInput[],
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absolute(item.path),
    })),
  };
}

export type ItemListJsonLdInput = {
  name: string;
  items: { name: string; url: string }[];
};

export function marketplaceItemListJsonLd({
  name,
  items,
}: ItemListJsonLdInput): Record<string, unknown> | null {
  if (items.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      url: item.url,
    })),
  };
}
