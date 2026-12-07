import { ShoppingBag, Store as StoreIcon } from "lucide-react";
import { ProductImageFrame } from "@/components/product-image/product-image-frame";
import { normalizeImagePresentation } from "@/lib/catalog/image-presentation";
import { productSlugOrId } from "@/lib/catalog/product-slug";
import { formatCurrency } from "@/lib/currency";
import type { Locale } from "@/lib/i18n/config";
import type { Translator } from "@/lib/i18n/translate";
import type { MarketplaceProduct } from "@/lib/marketplace/types";
import { productCanonicalUrl } from "@/lib/stores/metadata";
import { storePublicUrl } from "@/lib/stores/resolve";
import { discountPercent } from "@/lib/storefront/product-options";

/**
 * Card de produto do MARKETPLACE — server component puro, sem JS.
 *
 * Identidade preservada: o link PRINCIPAL aponta para o URL canônico do
 * produto NA LOJA DE ORIGEM (`productCanonicalUrl` — mesma fórmula do
 * sitemap e da vitrine; o marketplace agrega, nunca re-emite) e a linha
 * de loja é um link IRMÃO (nunca aninhado dentro de outro `<a>` — HTML
 * válido) para `storePublicUrl`.
 *
 * Apresentação: `ProductImageFrame` (sistema único — moldura quadrada,
 * superfície near-white, encaixe + zoom inteligente do
 * `SmartFitImage`), badge de desconto só quando o desconto é REAL
 * (promo < preço), preço em MOEDA DA LOJA, "vendido(s)" só com `units`
 * vindo do RPC (dado real). Sem foto existe fallback honesto (ícone +
 * alt i18n), nunca imagem inventada. Texto num único bloco (padding
 * único, linha de loja enxuta) — a imagem é o herói do card.
 *
 * `ProductCardContent` é o "miolo" (a caixa do card); `ProductCard` o
 * envolve em `<li>` para as grades. O carril da home usa o miolo dentro
 * do `<li>` de largura fixa — sem lista aninhada dentro de lista.
 */

type ProductCardProps = {
  product: MarketplaceProduct;
  locale: Locale;
  t: Translator;
  /** `true` na prateleira de vendas (só aí existe `units` real). */
  showUnits?: boolean;
};

export function ProductCardContent({
  product,
  locale,
  t,
  showUnits = false,
}: ProductCardProps) {
  const store = product.store;
  // Fail-closed (mesma disciplina do parser do RPC): produto sem loja de
  // origem confirmada não é renderizável honestamente — nenhum link morto.
  if (!store) return null;

  const href = productCanonicalUrl(store.slug, productSlugOrId(product));
  const discount = discountPercent(product.price, product.promo_price);
  const currency = store.currency;
  const units =
    showUnits && typeof product.units === "number" && product.units > 0
      ? product.units
      : null;

  return (
    <div className="flex w-full flex-col overflow-hidden rounded-xl bg-card shadow-[0_1px_2px_rgba(15,23,42,0.05)] ring-1 ring-black/[0.06] transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <a
        href={href}
        className="group flex flex-1 flex-col focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
      >
        <ProductImageFrame
          src={product.image_url}
          alt={`${t("storefront.productImageAlt")}: ${product.name}`}
          mode={normalizeImagePresentation(product.image_presentation)}
          zoomOnHover
          fallback={
            <span
              role="img"
              aria-label={t("storefront.noImageAlt")}
              className="flex h-full w-full items-center justify-center"
            >
              <ShoppingBag aria-hidden="true" className="size-7 text-brand-muted" />
            </span>
          }
        >
          {discount > 0 ? (
            <span className="absolute start-1.5 top-1.5 rounded-md bg-amber-400 px-1.5 py-0.5 text-[0.65rem] font-bold leading-none text-brand-dark shadow-sm">
              {`-${discount}%`}
            </span>
          ) : null}
        </ProductImageFrame>

        <div className="flex flex-1 flex-col gap-1 px-2 pt-2 pb-1 sm:px-2.5 sm:pt-2.5">
          <p className="line-clamp-2 text-[0.8125rem] font-medium leading-snug text-foreground sm:text-sm">
            {product.name}
          </p>
          <p className="mt-auto flex flex-wrap items-baseline gap-x-1.5">
            {product.promo_price !== null ? (
              <>
                <span className="text-sm font-bold text-brand-primary sm:text-[0.9375rem]">
                  {formatCurrency(product.promo_price, currency, locale)}
                </span>
                <span className="text-[0.6875rem] text-muted-foreground line-through">
                  {formatCurrency(product.price, currency, locale)}
                </span>
              </>
            ) : (
              <span className="text-sm font-bold text-foreground sm:text-[0.9375rem]">
                {formatCurrency(product.price, currency, locale)}
              </span>
            )}
          </p>
          {units !== null ? (
            <span className="text-[0.6875rem] text-muted-foreground">
              {t("marketplace.soldCount", { count: units })}
            </span>
          ) : null}
        </div>
      </a>

      <div className="px-2 pb-2 sm:px-2.5 sm:pb-2.5">
        <a
          href={storePublicUrl(store.slug)}
          className="inline-flex max-w-full items-center gap-1 text-[0.6875rem] text-muted-foreground transition hover:text-brand-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          <StoreIcon aria-hidden="true" className="size-3 shrink-0" />
          <span className="truncate">{store.name}</span>
        </a>
      </div>
    </div>
  );
}

/** Variante `<li>` para as grades (`ProductGrid`). */
export function ProductCard(props: ProductCardProps) {
  return (
    <li className="flex">
      <ProductCardContent {...props} />
    </li>
  );
}
