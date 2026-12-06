import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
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

type Props = {
  params: Promise<{ categorySlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * Página de categoria AGREGADA `/stores/categories/[slug]` — indexável
 * (canonical própria, título/description próprios, ItemList +
 * BreadcrumbList com itens reais) e com 404 REAL quando o slug não
 * existe entre as categorias com produto das lojas elegíveis (nunca
 * renderizar "categoria" vazia).
 *
 * A categoria vive NO PATH: os filtros de facetagem da página ignoram
 * `?category=` (o select de categoria fica de fora do form — trocar de
 * categoria navega para a rota da nova categoria via chips).
 *
 * `cache()` do React deduplica a leitura entre `generateMetadata` e o
 * render (uma passada de queries por requisição).
 */
const loadCategory = cache(async (categorySlug: string) => {
  const stores = await listActivePublicStores();
  const stats = await getMarketplaceStats(stores.map((store) => store.id));
  const category =
    stats.categories.find((item) => item.slug === categorySlug) ?? null;
  return { stores, stats, category };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { categorySlug } = await params;
  const { category } = await loadCategory(categorySlug);

  // 404 ANTES do streaming começar: `stores/loading.tsx` faz o shell
  // (fallback) esvaziar primeiro — um notFound() só no render cairia
  // DEPOIS do primeiro byte → status 200 + UI de 404 = soft-404 (docs
  // not-found.md: "Before streaming starts… 404. After streaming
  // starts… status remains 200"). A metadata resolve antes do shell,
  // então AQUI o status ainda é ajustável — mesma semântica de 404 da
  // categoria da vitrine (que não tem loading boundary).
  if (!category) notFound();

  const t = createTranslator(await getLocale());
  const title = `Elicani — ${category.name}`;
  const description = t("marketplace.metaCategory", {
    name: category.name,
  });
  return {
    title: { absolute: title },
    description,
    // Canônica FIXA na base (mesma política da listagem: paginação e
    // facetas consolidam, nunca canônica com query string).
    alternates: { canonical: `/stores/categories/${category.slug}` },
    openGraph: {
      title,
      description,
      url: `/stores/categories/${category.slug}`,
      type: "website",
    },
  };
}

export default async function MarketplaceCategoryPage({
  params,
  searchParams,
}: Props) {
  const { categorySlug } = await params;
  const { stores, stats, category } = await loadCategory(categorySlug);

  // Slug inexistente, sem produto ou loja fora do marketplace → 404 real.
  if (!category) notFound();

  const parsed = parseMarketplaceFilters(await searchParams);
  // A categoria é o PATH (não um filtro de faceta) — `?category=` da URL
  // é ignorado aqui para URL/breadcrumb/conteúdo nunca divergirem.
  const filters = { ...parsed, categorySlug: category.slug };

  const locale = await getLocale();
  const t = createTranslator(locale);
  const listing = await listMarketplaceProducts(stores, filters);

  const itemList = marketplaceItemListJsonLd({
    name: category.name,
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
  const breadcrumbPath = `/stores/categories/${category.slug}`;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumbs
        items={[
          { label: t("stores.title"), href: "/stores" },
          { label: t("marketplace.breadcrumbProducts"), href: "/stores/products" },
          { label: category.name },
        ]}
      />

      <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            {category.name}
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
          activeSlug={category.slug}
          showAll
        />
      </div>

      <div className="mt-5 flex flex-col gap-5 lg:flex-row lg:gap-6">
        <FilterSidebar
          action={breadcrumbPath}
          filters={{ ...filters, categorySlug: null }}
          categories={stats.categories}
          stores={stores}
          locale={locale}
          t={t}
          showCategory={false}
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
            basePath={breadcrumbPath}
            filters={{ ...filters, categorySlug: null }}
            pageCount={listing.pageCount}
            t={t}
          />
        </div>
      </div>

      <JsonLd
        data={marketplaceBreadcrumbJsonLd([
          { name: t("stores.title"), path: "/stores" },
          { name: t("marketplace.breadcrumbProducts"), path: "/stores/products" },
          { name: category.name, path: breadcrumbPath },
        ])}
      />
      {itemList ? <JsonLd data={itemList} /> : null}
    </div>
  );
}
