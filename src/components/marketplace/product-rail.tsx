import { ArrowRight } from "lucide-react";
import type { Locale } from "@/lib/i18n/config";
import type { Translator } from "@/lib/i18n/translate";
import type { MarketplaceProduct } from "@/lib/marketplace/types";
import { ProductCardContent } from "./product-card";

/**
 * Carril horizontal das seções da home do marketplace (mais vendidos /
 * em destaque / novos) — mesmo comportamento do carril do diretório:
 * scroll horizontal SÓ no carril, o corpo da página nunca transborda.
 * Cada card é âncora real; "Ver todos" liga para a listagem com o
 * filtro da seção (query string limpa, defaults omitidos).
 */
export function ProductRail({
  title,
  href,
  items,
  locale,
  t,
  showUnits = false,
}: {
  title: string;
  /**
   * Listagem de destino do "Ver todos" (ex.: `/stores/products?sort=newest`).
   * `null` = seção SEM link (ex.: mais vendidos — a listagem comum não
   * ordena por venda, um link "ver todos" mentiria o destino).
   */
  href: string | null;
  items: MarketplaceProduct[];
  locale: Locale;
  t: Translator;
  showUnits?: boolean;
}) {
  if (items.length === 0) return null;

  return (
    <section aria-label={title}>
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold tracking-tight sm:text-base">
          {title}
        </h2>
        {href ? (
          <a
            href={href}
            className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-brand-primary transition hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            {t("marketplace.seeAll")}
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </a>
        ) : null}
      </div>

      <ul className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-3">
        {items.map((product) => (
          <li
            key={`${product.store_id}-${product.id}`}
            className="flex w-[46%] shrink-0 snap-start sm:w-[13.5rem] lg:w-[15rem]"
          >
            <ProductCardContent
              product={product}
              locale={locale}
              t={t}
              showUnits={showUnits}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
