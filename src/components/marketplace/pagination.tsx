import type { Translator } from "@/lib/i18n/translate";
import { marketplaceQueryString } from "@/lib/marketplace/search-params";
import type { MarketplaceFilters } from "@/lib/marketplace/types";

/**
 * Paginação do marketplace — LINKS reais (`<a rel="prev/next">`) que
 * preservam todos os filtros ativos via query string limpa (defaults
 * omitidos). Sem JS: o navegador faz tudo. Página atual virava texto
 * (não link — nunca apontar para si mesmo); extremos viram spans
 * desabilitados (honesto: não existe link para inexiste).
 */
export function Pagination({
  basePath,
  filters,
  pageCount,
  t,
}: {
  basePath: string;
  filters: MarketplaceFilters;
  pageCount: number;
  t: Translator;
}) {
  if (pageCount <= 1) return null;

  const page = filters.page;
  const href = (target: number) =>
    `${basePath}${marketplaceQueryString(filters, { page: target })}`;

  const prevHref = page > 1 ? href(page - 1) : null;
  const nextHref = page < pageCount ? href(page + 1) : null;

  const linkClasses =
    "inline-flex items-center gap-1 rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium text-foreground transition hover:border-brand-primary hover:text-brand-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary";
  const disabledClasses =
    "inline-flex items-center gap-1 rounded-full border border-border/60 bg-background px-3.5 py-1.5 text-xs font-medium text-muted-foreground/60";

  return (
    <nav aria-label="pagination" className="mt-6 flex items-center justify-center gap-3">
      {prevHref ? (
        <a href={prevHref} rel="prev" className={linkClasses}>
          <span aria-hidden="true">←</span>
          {t("marketplace.prev")}
        </a>
      ) : (
        <span className={disabledClasses} aria-disabled="true">
          <span aria-hidden="true">←</span>
          {t("marketplace.prev")}
        </span>
      )}

      <span className="text-xs tabular-nums text-muted-foreground">
        {t("marketplace.pageOf", { page, total: pageCount })}
      </span>

      {nextHref ? (
        <a href={nextHref} rel="next" className={linkClasses}>
          {t("marketplace.next")}
          <span aria-hidden="true">→</span>
        </a>
      ) : (
        <span className={disabledClasses} aria-disabled="true">
          {t("marketplace.next")}
          <span aria-hidden="true">→</span>
        </span>
      )}
    </nav>
  );
}
