import { getCountryName } from "@/lib/countries";
import type { Locale } from "@/lib/i18n/config";
import type { Translator } from "@/lib/i18n/translate";
import type { MarketplaceCategory, MarketplaceFilters } from "@/lib/marketplace/types";
import type { PublicStoreSummary } from "@/lib/stores/queries";

/**
 * Filtros do marketplace — FORM GET nativo (zero JS): categoria, loja,
 * país (ISO real das lojas — interface de localização preparada, sem
 * geo-ranking), faixa de preço e ordenação. Tudo vira query string
 * limpa nos LINKS (defaults omitidos) e a "limpar" preserva a busca.
 *
 * Duas apresentações do MESMO formulário: `<aside>` fixo no desktop e
 * `<details>` nativo no mobile (disclosure sem JavaScript). Os ids são
 * prefixados por variante para os dois formulários coexistirem no DOM
 * sem colisão (só um fica visível por breakpoint).
 */

type FilterSidebarProps = {
  /** Action do form (rota da listagem daquele contexto). */
  action: string;
  filters: MarketplaceFilters;
  categories: MarketplaceCategory[];
  stores: PublicStoreSummary[];
  locale: Locale;
  t: Translator;
  /** `false` quando a categoria vive no PATH (página de categoria). */
  showCategory?: boolean;
};

const SELECT_CLASSES =
  "w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm text-foreground outline-none transition focus-visible:border-brand-primary focus-visible:ring-2 focus-visible:ring-brand-primary/25";

function FilterForm({
  action,
  filters,
  categories,
  stores,
  locale,
  t,
  showCategory,
  idPrefix,
}: FilterSidebarProps & { idPrefix: string }) {
  const countries = [...new Set(
    stores
      .map((store) => store.country)
      .filter((code): code is string => Boolean(code)),
  )]
    .sort()
    .map((code) => ({ code, name: getCountryName(code, locale) }));

  // "Limpar" mantém a BUSCA (é contexto da página, não filtro de faceta)
  // e zera o resto; na página de categoria o `category` mora no path.
  const clearHref = filters.q
    ? `${action}?${new URLSearchParams({ q: filters.q }).toString()}`
    : action;

  return (
    <form action={action} method="get" className="space-y-3.5">
      {filters.q ? <input type="hidden" name="q" value={filters.q} /> : null}

      {showCategory ? (
        <div>
          <label
            htmlFor={`${idPrefix}-category`}
            className="mb-1 block text-xs font-medium text-muted-foreground"
          >
            {t("marketplace.filterCategory")}
          </label>
          <select
            id={`${idPrefix}-category`}
            name="category"
            defaultValue={filters.categorySlug ?? ""}
            className={SELECT_CLASSES}
          >
            <option value="">{t("marketplace.allCategories")}</option>
            {categories.map((category) => (
              <option key={category.slug} value={category.slug}>
                {`${category.name} (${category.product_count})`}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div>
        <label
          htmlFor={`${idPrefix}-store`}
          className="mb-1 block text-xs font-medium text-muted-foreground"
        >
          {t("marketplace.filterStore")}
        </label>
        <select
          id={`${idPrefix}-store`}
          name="store"
          defaultValue={filters.storeSlug ?? ""}
          className={SELECT_CLASSES}
        >
          <option value="">{t("marketplace.allStores")}</option>
          {stores.map((store) => (
            <option key={store.id} value={store.slug}>
              {store.name}
            </option>
          ))}
        </select>
      </div>

      {countries.length > 1 ? (
        <div>
          <label
            htmlFor={`${idPrefix}-country`}
            className="mb-1 block text-xs font-medium text-muted-foreground"
          >
            {t("marketplace.filterCountry")}
          </label>
          <select
            id={`${idPrefix}-country`}
            name="country"
            defaultValue={filters.context.country ?? ""}
            className={SELECT_CLASSES}
          >
            <option value="">{t("marketplace.allCountries")}</option>
            {countries.map((country) => (
              <option key={country.code} value={country.code}>
                {country.name}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <fieldset>
        <legend className="mb-1 text-xs font-medium text-muted-foreground">
          {t("marketplace.filterPrice")}
        </legend>
        <div className="flex items-center gap-2">
          <input
            id={`${idPrefix}-min`}
            name="min"
            type="number"
            min={0}
            step="any"
            inputMode="decimal"
            defaultValue={filters.minPrice ?? ""}
            placeholder={t("marketplace.filterMin")}
            aria-label={t("marketplace.filterMin")}
            className={SELECT_CLASSES}
          />
          <span aria-hidden="true" className="text-muted-foreground">
            –
          </span>
          <input
            id={`${idPrefix}-max`}
            name="max"
            type="number"
            min={0}
            step="any"
            inputMode="decimal"
            defaultValue={filters.maxPrice ?? ""}
            placeholder={t("marketplace.filterMax")}
            aria-label={t("marketplace.filterMax")}
            className={SELECT_CLASSES}
          />
        </div>
      </fieldset>

      <div>
        <label
          htmlFor={`${idPrefix}-sort`}
          className="mb-1 block text-xs font-medium text-muted-foreground"
        >
          {t("marketplace.sort")}
        </label>
        <select
          id={`${idPrefix}-sort`}
          name="sort"
          defaultValue={filters.sort}
          className={SELECT_CLASSES}
        >
          <option value="recommended">{t("marketplace.sortRecommended")}</option>
          <option value="newest">{t("marketplace.sortNewest")}</option>
          <option value="price-asc">{t("marketplace.sortPriceAsc")}</option>
          <option value="price-desc">{t("marketplace.sortPriceDesc")}</option>
        </select>
      </div>

      <div className="flex items-center gap-2 pt-0.5">
        <button
          type="submit"
          className="flex-1 rounded-lg bg-brand-primary px-3 py-2 text-xs font-semibold text-white transition hover:bg-brand-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          {t("marketplace.filterApply")}
        </button>
        <a
          href={clearHref}
          className="rounded-lg border border-border px-3 py-2 text-xs font-medium text-muted-foreground transition hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          {t("marketplace.filterClear")}
        </a>
      </div>
    </form>
  );
}

export function FilterSidebar(props: FilterSidebarProps) {
  const { t } = props;

  return (
    <>
      {/* Desktop: coluna fixa */}
      <aside className="hidden shrink-0 lg:block lg:w-56">
        <div className="rounded-xl border border-border/70 bg-card p-4 shadow-sm">
          <h2 className="mb-3 text-sm font-semibold tracking-tight">
            {t("marketplace.filters")}
          </h2>
          <FilterForm {...props} idPrefix="mkf-d" />
        </div>
      </aside>

      {/* Mobile: disclosure nativo (sem JavaScript) */}
      <details className="rounded-xl border border-border/70 bg-card shadow-sm lg:hidden">
        <summary className="cursor-pointer select-none px-4 py-3 text-sm font-semibold tracking-tight">
          {t("marketplace.filters")}
        </summary>
        <div className="border-t border-border/70 px-4 py-4">
          <FilterForm {...props} idPrefix="mkf-m" />
        </div>
      </details>
    </>
  );
}
