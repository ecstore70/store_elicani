import type { Metadata } from "next";
import { ArrowRight, Store } from "lucide-react";
import { ProductRail } from "@/components/marketing/product-rail";
import { Logo } from "@/components/shared/logo";
import { listShowcaseSelectionByStore } from "@/lib/catalog/queries";
import { getLocale } from "@/lib/i18n/locale";
import { createTranslator } from "@/lib/i18n/translate";
import { listActivePublicStores } from "@/lib/stores/queries";
import { storePublicUrl } from "@/lib/stores/resolve";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = createTranslator(await getLocale());
  const title = `Elicani — ${t("stores.title")}`;
  const description = t("stores.intro");
  return {
    // `absolute`: nas páginas da PLATAFORMA o título é completo (mesmo
    // padrão de /faq) — nunca herda template de outro segmento.
    title: { absolute: title },
    description,
    alternates: { canonical: "/stores" },
    openGraph: {
      title,
      description,
      url: "/stores",
      type: "website",
    },
  };
}

/**
 * Descoberta pública de lojas `/stores` — a ponte CRAWLÁVEL
 * `elicani.site → /stores → loja do comerciante` (o sitemap não é mais a
 * única relação entre a plataforma e as vitrines).
 *
 *  • server component puro: sem JavaScript, links reais `<a href>` no
 *    URL canônico de cada loja (`storePublicUrl` — mesma fonte do
 *    sitemap/canônica) e, dentro de cada vitrine, âncoras para o URL
 *    canônico de cada produto;
 *  • MULTITENANT por construção: a lista nasce do banco a cada
 *    requisição (RLS público = só lojas ATIVAS + filtro redundante) —
 *    loja nova aparece sozinha; inativada/desativada desaparece daqui e
 *    do sitemap sem mudança de código. Nenhum lojista, loja, slug ou
 *    dado é fixo aqui; os produtos vêm de `listShowcaseSelectionByStore`
 *    (prioridade: vendas reais por loja → destaque do comerciante →
 *    primeiros produtos disponíveis) — nada é fabricado;
 *  • identidade Elicani primeiro (hero compacto + superfícies próprias),
 *    a loja é CONTEXTO e os produtos são o foco de cada vitrine;
 *  • sem contadores inventados, sem JSON-LD falso, sem links para rotas
 *    privadas; o idioma de todo o texto vem do sistema i18n existente
 *    (cookie `elicani_locale` → padrão).
 */

export default async function StoresPage() {
  const locale = await getLocale();
  const t = createTranslator(locale);
  const stores = await listActivePublicStores();
  const selections = await listShowcaseSelectionByStore(
    stores.map((store) => store.id),
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      <section className="relative overflow-hidden rounded-2xl bg-brand-dark px-6 py-10 text-center sm:px-12 sm:py-12">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -end-8 -top-8 opacity-[0.08]"
        >
          <Logo markOnly className="h-32 w-32 sm:h-40 sm:w-40" />
        </span>
        <div className="relative">
          <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            {`Elicani — ${t("stores.title")}`}
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-white/70">
            {t("stores.intro")}
          </p>
        </div>
      </section>

      {stores.length === 0 ? (
        <div className="mt-8 flex flex-col items-center rounded-2xl bg-brand-background px-6 py-14 text-center sm:mt-10">
          <Store aria-hidden="true" className="size-8 text-brand-muted" />
          <p className="mt-3 max-w-md text-base leading-relaxed text-muted-foreground">
            {t("stores.empty")}
          </p>
        </div>
      ) : (
        <ul className="mt-6 space-y-6 sm:mt-8 sm:space-y-8">
          {stores.map((store) => {
            const selection = selections.get(store.id);
            const products = selection?.products ?? [];
            // Prioridade interna (vendas reais → destaque do comerciante →
            // fallback) com rótulo SIMPLES: vendas e destaque partilham
            // "Em destaque" — a interface nunca rotula como ranking de
            // vendas; só a origem muda o que o carril contém.
            const highlighted =
              selection?.source === "sales" ||
              selection?.source === "featured";
            const label = highlighted
              ? t("stores.featured")
              : t("stores.products");
            const initial =
              Array.from(store.name.trim())[0]?.toUpperCase() ?? "";

            return (
              <li
                key={store.id}
                className="overflow-hidden rounded-2xl bg-brand-background shadow-[0_1px_3px_rgba(15,23,42,0.05)] ring-1 ring-black/[0.04]"
              >
                {store.banner_url ? (
                  <div className="relative h-16 w-full overflow-hidden sm:h-24">
                    {/* Imagens dos lojistas vêm do storage (sem domínio
                        configurado no otimizador) — mesmo padrão da vitrine. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={store.banner_url}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : null}

                <div className="p-4 sm:p-6">
                  <div className="flex items-start gap-3.5">
                    {store.logo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={store.logo_url}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="h-12 w-12 shrink-0 rounded-xl object-cover ring-1 ring-black/5 sm:h-14 sm:w-14"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-primary/10 text-lg font-semibold text-brand-primary ring-1 ring-brand-primary/15 sm:h-14 sm:w-14"
                      >
                        {initial}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate text-base font-semibold tracking-tight sm:text-lg">
                        {store.name}
                      </h2>
                      {store.description ? (
                        <p className="mt-0.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                          {store.description}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <ProductRail
                    storeSlug={store.slug}
                    products={products}
                    label={label}
                    featured={highlighted}
                    locale={locale}
                    t={t}
                  />

                  <a
                    href={storePublicUrl(store.slug)}
                    aria-label={`${t("stores.viewStore")}: ${store.name}`}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-brand-primary px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                  >
                    {t("stores.viewStore")}
                    <ArrowRight aria-hidden="true" className="size-3.5" />
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
