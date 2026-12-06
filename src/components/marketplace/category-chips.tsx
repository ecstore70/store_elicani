import { LayoutGrid } from "lucide-react";
import type { Translator } from "@/lib/i18n/translate";
import type { MarketplaceCategory } from "@/lib/marketplace/types";

/**
 * Chips de categoria (rail horizontal com scroll) — navegação rápida do
 * marketplace. Só entram categorias COM produto disponível (contagem
 * real). O chip ativo (`aria-current`) marca a página atual. `showAll`
 * adiciona o chip "tudo" apontando para a listagem geral.
 */
export function CategoryChips({
  categories,
  t,
  activeSlug = null,
  showAll = false,
  allHref = "/stores/products",
}: {
  categories: MarketplaceCategory[];
  t: Translator;
  activeSlug?: string | null;
  showAll?: boolean;
  allHref?: string;
}) {
  if (categories.length === 0 && !showAll) return null;

  return (
    <ul className="flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {showAll ? (
        <li className="shrink-0 snap-start">
          <a
            href={allHref}
            aria-current={activeSlug === null ? "page" : undefined}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary ${
              activeSlug === null
                ? "border-brand-primary bg-brand-primary text-white"
                : "border-border bg-background text-foreground hover:border-brand-primary hover:text-brand-primary"
            }`}
          >
            <LayoutGrid aria-hidden="true" className="size-3.5" />
            {t("marketplace.allCategories")}
          </a>
        </li>
      ) : null}
      {categories.map((category) => {
        const active = category.slug === activeSlug;
        return (
          <li key={category.slug} className="shrink-0 snap-start">
            <a
              href={`/stores/categories/${category.slug}`}
              aria-current={active ? "page" : undefined}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary ${
                active
                  ? "border-brand-primary bg-brand-primary text-white"
                  : "border-border bg-background text-foreground hover:border-brand-primary hover:text-brand-primary"
              }`}
            >
              {category.name}
              <span
                className={`text-[0.625rem] tabular-nums ${active ? "text-white/75" : "text-muted-foreground"}`}
              >
                {category.product_count}
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
