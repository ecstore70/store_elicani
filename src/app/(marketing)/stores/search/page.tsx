import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/marketplace/breadcrumbs";
import { CategoryChips } from "@/components/marketplace/category-chips";
import { EmptyState } from "@/components/marketplace/empty-state";
import { FilterSidebar } from "@/components/marketplace/filter-sidebar";
import { Pagination } from "@/components/marketplace/pagination";
import { ProductGrid } from "@/components/marketplace/product-grid";
import { SearchForm } from "@/components/marketplace/search-form";
import { SectionHeader } from "@/components/marketplace/section-header";
import { StoreCard } from "@/components/marketplace/store-card";
import { getLocale } from "@/lib/i18n/locale";
import { createTranslator } from "@/lib/i18n/translate";
import {
  getMarketplaceStats,
  listMarketplaceProducts,
  searchMarketplaceStores,
} from "@/lib/marketplace/queries";
import { parseMarketplaceFilters } from "@/lib/marketplace/search-params";
import { listActivePublicStores } from "@/lib/stores/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = createTranslator(await getLocale());
  const title = `Elicani — ${t("marketplace.searchLabel")}`;
  const description = t("marketplace.metaSearch");
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: "/stores/search" },
    // Resultado de busca é conteúdo derivado (mesmo `q` → mesma página,
    // muitas URLs): nunca indexar, mas SEGUIR os links (fachada → lojas
    // e produtos continuam crawláveis a partir daqui).
    robots: { index: false, follow: true },
    openGraph: {
      title,
      description,
      url: "/stores/search",
      type: "website",
    },
  };
}

/**
 * Busca do marketplace `/stores/search?q=` — `noindex,follow` (fachada
 * derivada de query string), resultados das TRÊS dimensões reais:
 * produtos (ilike nome/descrição, já sanitizado), categorias agregadas
 * que casam com o texto e lojas cujo nome casa. Filtros de facetagem
 * continuam válidos aqui (form preserva `q` via hidden input).
 */
export default async function MarketplaceSearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filters = parseMarketplaceFilters(params);
  const locale = await getLocale();
  const t = createTranslator(locale);

  const stores = await listActivePublicStores();

  // Sem texto de busca → só a barra (nada de "sem resultados" para
  // quem ainda não buscou; a página é a própria caixa de busca).
  if (!filters.q || stores.length === 0) {
    return (
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <Breadcrumbs
          items={[
            { label: t("stores.title"), href: "/stores" },
            { label: t("marketplace.searchLabel") },
          ]}
        />
        <div className="mt-4 max-w-xl">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            {t("marketplace.searchLabel")}
          </h1>
          <div className="mt-4">
            <SearchForm t={t} variant="hero" />
          </div>
        </div>
      </div>
    );
  }

  const q = filters.q;
  const [stats, listing, storeMatches] = await Promise.all([
    getMarketplaceStats(stores.map((store) => store.id)),
    listMarketplaceProducts(stores, filters),
    searchMarketplaceStores(stores, q),
  ]);

  const needle = q.toLowerCase();
  const categoryMatches = stats.categories.filter(
    (category) =>
      category.name.toLowerCase().includes(needle) ||
      category.slug.includes(needle),
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumbs
        items={[
          { label: t("stores.title"), href: "/stores" },
          { label: t("marketplace.searchLabel") },
        ]}
      />

      <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            {t("marketplace.resultsFor", { q })}
          </h1>
          <p className="mt-1 text-xs tabular-nums text-muted-foreground">
            {t("marketplace.productsCount", { count: listing.total })}
          </p>
        </div>
        <div className="w-full sm:max-w-sm">
          <SearchForm t={t} variant="compact" q={q} />
        </div>
      </div>

      {categoryMatches.length > 0 ? (
        <section aria-label={t("marketplace.categories")} className="mt-5">
          <SectionHeader title={t("marketplace.categories")} t={t} />
          <CategoryChips categories={categoryMatches} t={t} showAll />
        </section>
      ) : null}

      <div className="mt-5 flex flex-col gap-5 lg:flex-row lg:gap-6">
        <FilterSidebar
          action="/stores/search"
          filters={filters}
          categories={stats.categories}
          stores={stores}
          locale={locale}
          t={t}
        />

        <div className="min-w-0 flex-1">
          {listing.items.length === 0 ? (
            <EmptyState
              title={t("marketplace.noResults")}
              hint={t("marketplace.noResultsHint")}
            />
          ) : (
            <ProductGrid items={listing.items} locale={locale} t={t} />
          )}

          <Pagination
            basePath="/stores/search"
            filters={filters}
            pageCount={listing.pageCount}
            t={t}
          />
        </div>
      </div>

      {storeMatches.length > 0 ? (
        <section aria-label={t("marketplace.stores")} className="mt-9">
          <SectionHeader title={t("marketplace.stores")} t={t} />
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {storeMatches.map((store) => (
              <StoreCard
                key={store.id}
                store={store}
                productCount={stats.storeCounts.get(store.id) ?? 0}
                locale={locale}
                t={t}
              />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
