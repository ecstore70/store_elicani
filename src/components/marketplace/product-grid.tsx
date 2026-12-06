import type { Locale } from "@/lib/i18n/config";
import type { Translator } from "@/lib/i18n/translate";
import type { MarketplaceProduct } from "@/lib/marketplace/types";
import { ProductCard } from "./product-card";

/**
 * Grade de produtos do marketplace — 2 colunas no mobile (densidade de
 * app comercial), 3–4 no desktop. Server component puro; vazio → `null`
 * (a página decide o estado vazio com `EmptyState`, com a mensagem
 * certa para o contexto).
 */
export function ProductGrid({
  items,
  locale,
  t,
  showUnits = false,
}: {
  items: MarketplaceProduct[];
  locale: Locale;
  t: Translator;
  showUnits?: boolean;
}) {
  if (items.length === 0) return null;

  return (
    <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3 xl:grid-cols-4">
      {items.map((product) => (
        <ProductCard
          key={`${product.store_id}-${product.id}`}
          product={product}
          locale={locale}
          t={t}
          showUnits={showUnits}
        />
      ))}
    </ul>
  );
}
