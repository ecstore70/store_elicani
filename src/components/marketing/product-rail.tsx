import { ShoppingBag, Star } from "lucide-react";
import { productSlugOrId } from "@/lib/catalog/product-slug";
import type { ShowcaseProduct } from "@/lib/catalog/queries";
import { formatCurrency } from "@/lib/currency";
import type { Locale } from "@/lib/i18n/config";
import type { Translator } from "@/lib/i18n/translate";
import { productCanonicalUrl } from "@/lib/stores/metadata";
import { discountPercent } from "@/lib/storefront/product-options";

/**
 * Carril de produtos do diretório público (/stores) — server component puro,
 * SEM JavaScript: cada card é uma âncora `<a>` para o URL canônico do
 * produto (`productCanonicalUrl` — a mesma fórmula do sitemap/canônica), ou
 * seja, um link rastreável de verdade, não um clique de cliente.
 *
 * Visual: o produto é o herói do card — proporção FIXA (`aspect-[4/3]`) com
 * `object-contain` para nunca cortar a foto (o encaixe restante vira
 * respiro branco, não borda cortada). Promoção mostra o desconto em %  sobre a imagem e o preço antigo riscado; sem foto existe um fallback
 * honesto (ícone + alt i18n), nunca uma imagem inventada.
 *
 * No mobile o carril é a ÚNICA coisa com scroll horizontal da página
 * (`overflow-x-auto`, largura de card proporcional ~44%); o corpo da página
 * nunca transborda. Desktop alarga os cards progressivamente.
 */

type ProductRailProps = {
  /** Slug da loja — monta o URL canônico de cada produto. */
  storeSlug: string;
  /** Produtos já limitados por loja pela query do diretório. */
  products: ShowcaseProduct[];
  /** Rótulo da seção: destaque (marcação do comerciante) ou produtos. */
  label: string;
  /** `true` quando TODO o carril nasceu de `is_featured`. */
  featured: boolean;
  locale: Locale;
  t: Translator;
};

export function ProductRail({
  storeSlug,
  products,
  label,
  featured,
  locale,
  t,
}: ProductRailProps) {
  if (products.length === 0) {
    return null;
  }

  return (
    <div className="mt-4">
      <h3 className="flex items-center gap-1.5 text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-brand-primary">
        {featured ? (
          <Star aria-hidden="true" className="size-3.5 fill-current" />
        ) : (
          <ShoppingBag aria-hidden="true" className="size-3.5" />
        )}
        {label}
      </h3>

      <ul className="mt-2.5 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {products.map((product) => {
          const href = productCanonicalUrl(storeSlug, productSlugOrId(product));
          const discount = discountPercent(product.price, product.promo_price);
          const currency = product.store.currency;

          return (
            <li
              key={product.id}
              className="w-[44%] shrink-0 snap-start sm:w-[13.5rem] lg:w-[15rem]"
            >
              <a
                href={href}
                className="group block overflow-hidden rounded-xl bg-background shadow-sm ring-1 ring-black/5 transition duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-white">
                  {product.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={product.image_url}
                      alt={`${t("storefront.productImageAlt")}: ${product.name}`}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-contain p-2.5 transition-transform duration-300 group-hover:scale-[1.04]"
                    />
                  ) : (
                    <span
                      role="img"
                      aria-label={t("storefront.noImageAlt")}
                      className="flex h-full w-full items-center justify-center bg-brand-background"
                    >
                      <ShoppingBag
                        aria-hidden="true"
                        className="size-7 text-brand-muted"
                      />
                    </span>
                  )}
                  {discount > 0 ? (
                    <span className="absolute start-2 top-2 rounded-full bg-amber-400 px-2 py-0.5 text-[0.7rem] font-bold leading-none text-brand-dark shadow-sm">
                      {`-${discount}%`}
                    </span>
                  ) : null}
                </div>

                <div className="p-3">
                  <h4 className="line-clamp-2 text-sm font-medium leading-snug">
                    {product.name}
                  </h4>
                  <p className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 text-sm">
                    {product.promo_price !== null ? (
                      <>
                        <span className="font-semibold text-brand-primary">
                          {formatCurrency(product.promo_price, currency, locale)}
                        </span>
                        <span className="text-xs text-muted-foreground line-through">
                          {formatCurrency(product.price, currency, locale)}
                        </span>
                      </>
                    ) : (
                      <span className="font-semibold">
                        {formatCurrency(product.price, currency, locale)}
                      </span>
                    )}
                  </p>
                </div>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
