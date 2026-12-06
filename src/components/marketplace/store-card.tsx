import { ArrowRight, Globe } from "lucide-react";
import type { Locale } from "@/lib/i18n/config";
import { getCountryName } from "@/lib/countries";
import type { Translator } from "@/lib/i18n/translate";
import type { PublicStoreSummary } from "@/lib/stores/queries";
import { storePublicUrl } from "@/lib/stores/resolve";

/**
 * Cartão de LOJA do diretório do marketplace — identidade do comerciante
 * em primeiro plano: banner, logo, nome, descrição, PAÍS real
 * (`Intl.DisplayNames` via `getCountryName` — nunca dado inventado) e
 * contagem de produtos vinda das estatísticas. CTA = link real para o
 * catálogo próprio (`storePublicUrl`).
 *
 * Contagem em texto (não link): a listagem filtrada por loja está a um
 * clique do chip/catálogo — o cartão não duplica navegação.
 */
export function StoreCard({
  store,
  productCount,
  locale,
  t,
}: {
  store: PublicStoreSummary;
  productCount: number;
  locale: Locale;
  t: Translator;
}) {
  const initial = Array.from(store.name.trim())[0]?.toUpperCase() ?? "";

  return (
    <li className="flex flex-col overflow-hidden rounded-2xl bg-card shadow-[0_1px_3px_rgba(15,23,42,0.05)] ring-1 ring-black/[0.06] transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <a
        href={storePublicUrl(store.slug)}
        className="group block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        aria-label={`${t("stores.viewStore")}: ${store.name}`}
      >
        {store.banner_url ? (
          <div className="relative h-16 w-full overflow-hidden bg-brand-background sm:h-20">
            {/* Imagens dos lojistas vêm do storage (sem domínio no
                otimizador) — mesmo padrão da vitrine. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={store.banner_url}
              alt=""
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          </div>
        ) : (
          <div className="h-16 w-full bg-brand-dark sm:h-20" />
        )}

        <div className="flex items-start gap-3 px-3.5 pt-3 sm:px-4">
          {store.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={store.logo_url}
              alt=""
              loading="lazy"
              decoding="async"
              className="-mt-7 size-12 shrink-0 rounded-xl object-cover ring-2 ring-card sm:size-14"
            />
          ) : (
            <span
              aria-hidden="true"
              className="-mt-7 flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-primary text-lg font-semibold text-white ring-2 ring-card sm:size-14"
            >
              {initial}
            </span>
          )}
          <div className="min-w-0 flex-1 pt-1">
            <h3 className="truncate text-sm font-semibold tracking-tight sm:text-[0.9375rem]">
              {store.name}
            </h3>
            {store.country ? (
              <span className="mt-0.5 flex items-center gap-1 text-[0.6875rem] text-muted-foreground">
                <Globe aria-hidden="true" className="size-3" />
                {getCountryName(store.country, locale)}
              </span>
            ) : null}
          </div>
        </div>

        <div className="px-3.5 pb-0 pt-2 sm:px-4">
          {store.description ? (
            <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
              {store.description}
            </p>
          ) : null}
        </div>
      </a>

      <div className="mt-auto flex items-center justify-between gap-3 px-3.5 pb-3.5 pt-2.5 sm:px-4">
        <span className="text-[0.6875rem] tabular-nums text-muted-foreground">
          {t("marketplace.productsCount", { count: productCount })}
        </span>
        <a
          href={storePublicUrl(store.slug)}
          className="inline-flex items-center gap-1 text-[0.6875rem] font-semibold text-brand-primary transition hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          {t("stores.viewStore")}
          <ArrowRight aria-hidden="true" className="size-3" />
        </a>
      </div>
    </li>
  );
}
