import { Search } from "lucide-react";
import type { Translator } from "@/lib/i18n/translate";

/**
 * Busca do marketplace — FORM GET nativo (`action="/stores/search"`),
 * zero JavaScript obrigatório: funciona com JS desativado, é rastreável
 * e reaproveita a navegação do navegador. O input limita o comprimento
 * (mesmo teto da sanitização server-side) e o botão é acessível.
 */
export function SearchForm({
  t,
  q = "",
  variant = "hero",
}: {
  t: Translator;
  /** Valor atual (página de resultados). */
  q?: string;
  /** `hero` = barra alta da home; `compact` = topo das demais rotas. */
  variant?: "hero" | "compact";
}) {
  const height = variant === "hero" ? "h-12 sm:h-13" : "h-10";
  const textSize = variant === "hero" ? "text-sm sm:text-base" : "text-sm";

  return (
    <form
      action="/stores/search"
      method="get"
      role="search"
      className="w-full"
    >
      <label htmlFor="marketplace-search" className="sr-only">
        {t("marketplace.searchLabel")}
      </label>
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground sm:size-4.5"
        />
        <input
          id="marketplace-search"
          name="q"
          type="search"
          defaultValue={q}
          maxLength={80}
          autoComplete="off"
          placeholder={t("marketplace.searchPlaceholder")}
          className={`${height} ${textSize} w-full rounded-full border border-border bg-background ps-10 pe-24 text-foreground shadow-sm outline-none transition placeholder:text-muted-foreground focus-visible:border-brand-primary focus-visible:ring-2 focus-visible:ring-brand-primary/25 sm:pe-28`}
        />
        <button
          type="submit"
          className={`${variant === "hero" ? "h-9 px-4 text-sm" : "h-8 px-3 text-xs"} absolute end-1.5 top-1/2 -translate-y-1/2 rounded-full bg-brand-primary font-semibold text-white transition hover:bg-brand-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary`}
        >
          {t("marketplace.searchButton")}
        </button>
      </div>
    </form>
  );
}
