import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/marketplace/breadcrumbs";
import { CategoryChips } from "@/components/marketplace/category-chips";
import { EmptyState } from "@/components/marketplace/empty-state";
import { FilterSidebar } from "@/components/marketplace/filter-sidebar";
import { Pagination } from "@/components/marketplace/pagination";
import { ProductGrid } from "@/components/marketplace/product-grid";
import { SearchForm } from "@/components/marketplace/search-form";
import { JsonLd } from "@/components/shared/json-ld";
import { productSlugOrId } from "@/lib/catalog/product-slug";
import { getLocale } from "@/lib/i18n/locale";
import { createTranslator } from "@/lib/i18n/translate";
import {
  marketplaceBreadcrumbJsonLd,
  marketplaceItemListJsonLd,
} from "@/lib/marketplace/json-ld";
import {
  getMarketplaceStats,
  listMarketplaceProducts,
} from "@/lib/marketplace/queries";
import { parseMarketplaceFilters } from "@/lib/marketplace/search-params";
import { productCanonicalUrl } from "@/lib/stores/metadata";
import { listActivePublicStores } from "@/lib/stores/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = createTranslator(await getLocale());
  const title = `Elicani — ${t("stores.products")}`;
  const description = t("marketplace.metaProducts");
  return {
    title: { absolute: title },
    description,
    // Canônica FIXA na base: variantes com filtro/página são a mesma
    // listagem com predicados (URLs de faceta consolidam aqui — nunca
    // canônica apontando para query string).
    alternates: { canonical: "/stores/products" },
    openGraph: {
      title,
      description,
      url: "/stores/products",
      type: "website",
    },
  };
}

/**
 * Listagem COMPLETA do marketplace `/stores/products` — filtros e
 * paginação via FORMS GET nativos (zero JS), tudo validado em
 * `parseMarketplaceFilters` (puro, testado). A consulta é UMA (produtos
 * das lojas elegíveis com count exato) — cada produto aparece uma vez,
 * com o link canônico da loja de origem. JSON-LD só com o que está na
 * tela: ItemList dos produtos visíveis + BreadcrumbList desenhado.
 */
export default async function MarketplaceProductsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filters = parseMarketplaceFilters(params);
  const locale = await getLocale();
  const t = createTranslator(locale);

  const stores = await listActivePublicStores();
  const [stats, listing] = await Promise.all([
    getMarketplaceStats(stores.map((store) => store.id)),
    listMarketplaceProducts(stores, filters),
  ]);

  const itemList = marketplaceItemListJsonLd({
    name: t("stores.products"),
    items: listing.items.flatMap((product) =>
      product.store
        ? [
            {
              name: product.name,
              url: productCanonicalUrl(
                product.store.slug,
                productSlugOrId(product),
              ),
            },
          ]
        : [],
    ),
  });

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumbs
        items={[
          { label: t("stores.title"), href: "/stores" },
          { label: t("marketplace.breadcrumbProducts") },
        ]}
      />

      <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            {t("stores.products")}
          </h1>
          <p className="mt-1 text-xs tabular-nums text-muted-foreground">
            {t("marketplace.productsCount", { count: listing.total })}
          </p>
        </div>
        <div className="w-full sm:max-w-sm">
          <SearchForm t={t} variant="compact" />
        </div>
      </div>

      <div className="mt-5">
        <CategoryChips
          categories={stats.categories}
          t={t}
          activeSlug={filters.categorySlug}
          showAll
        />
      </div>

      <div className="mt-5 flex flex-col gap-5 lg:flex-row lg:gap-6">
        <FilterSidebar
          action="/stores/products"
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
              action={{
                href: "/stores/products",
                label: t("marketplace.filterClear"),
              }}
            />
          ) : (
            <ProductGrid items={listing.items} locale={locale} t={t} />
          )}

          <Pagination
            basePath="/stores/products"
            filters={filters}
            pageCount={listing.pageCount}
            t={t}
          />
        </div>
      </div>

      <JsonLd
        data={marketplaceBreadcrumbJsonLd([
          { name: t("stores.title"), path: "/stores" },
          { name: t("marketplace.breadcrumbProducts"), path: "/stores/products" },
        ])}
      />
      {itemList ? <JsonLd data={itemList} /> : null}
    </div>
  );
}
