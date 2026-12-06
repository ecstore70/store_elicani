import type { Metadata } from "next";
import { Suspense } from "react";
import { CategoryChips } from "@/components/marketplace/category-chips";
import { EmptyState } from "@/components/marketplace/empty-state";
import { MarketplaceSkeleton } from "@/components/marketplace/marketplace-skeleton";
import { ProductRail } from "@/components/marketplace/product-rail";
import { SearchForm } from "@/components/marketplace/search-form";
import { SectionHeader } from "@/components/marketplace/section-header";
import { StoreCard } from "@/components/marketplace/store-card";
import { Logo } from "@/components/shared/logo";
import type { Locale } from "@/lib/i18n/config";
import { getLocale } from "@/lib/i18n/locale";
import { createTranslator, type Translator } from "@/lib/i18n/translate";
import {
  getMarketplaceStats,
  listMarketplaceBestSellers,
  listMarketplaceFeatured,
  listMarketplaceNewest,
  type MarketplaceStats,
} from "@/lib/marketplace/queries";
import { listActivePublicStores } from "@/lib/stores/queries";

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

const EMPTY_STATS: MarketplaceStats = {
  storeCounts: new Map(),
  categories: [],
};

/**
 * Home do MARKETPLACE `/stores` — a ponte CRAWLÁVEL
 * `elicani.site → /stores → loja do comerciante` (o sitemap não é mais a
 * única relação entre a plataforma e as vitrines), agora como agregação
 * de catálogos:
 *
 *  • server component puro (`instant = false`): sem JavaScript, busca é
 *    FORM GET nativo, cards são âncoras REAIS para o URL canônico do
 *    produto NA LOJA DE ORIGEM (`productCanonicalUrl`) e da loja
 *    (`storePublicUrl` — mesma fonte do sitemap/canônica). O marketplace
 *    AGREGA: cada produto aparece uma vez, com identidade de catálogo/loja
 *    de origem intacta;
 *  • MULTITENANT por construção: lojas vêm de `listActivePublicStores`
 *    (RLS público + `is_active` + `marketplace_enabled` — os 3 estados do
 *    modelo de publicação, redundantes de propósito); contagens e
 *    categorias nascem dos produtos REAIS (`getMarketplaceStats`);
 *  • DADO REAL SÓ: "mais vendidos" = RPC global com whitelist de venda
 *    válida (some se vazia), "em destaque" = `is_featured`, "novos" =
 *    `created_at`, desconto = promo < preço, contagens = contagem. Sem
 *    rating, review, "popular" ou contador inventado;
 *  • sem JSON-LD nesta página (contrato "structured data só onde é
 *    real" — as rotas novas do marketplace levam ItemList/Breadcrumb
 *    com itens de verdade), sem links para rotas privadas; todo texto
 *    vem do i18n (cookie `elicani_locale` → padrão).
 */

export default async function StoresPage() {
  const locale = await getLocale();
  const t = createTranslator(locale);
  return (
    // Suspense INTERNO (não `loading.tsx` de segmento): o fallback
    // esvazia só ESTA árvore — `/stores/categories/*` fica sem
    // boundary, então o `notFound()` daquele caminho cai ANTES do
    // primeiro byte e devolve 404 real. Com `loading.tsx` em `stores/`
    // o streaming já teria começado no shell e o status ficaria 200
    // (docs loading.md, "Status codes"; a alternativa oficial — checar
    // no proxy — duplicaria o gate de categoria; a fonte única
    // continua sendo esta página).
    <Suspense fallback={<MarketplaceSkeleton />}>
      <MarketplaceHome locale={locale} t={t} />
    </Suspense>
  );
}

/**
 * Conteúdo da home — filho do Suspense acima (queries por requisição).
 * Sem lojas → nenhuma query de catálogo (estado vazio já responde).
 */
async function MarketplaceHome({
  locale,
  t,
}: {
  locale: Locale;
  t: Translator;
}) {
  const stores = await listActivePublicStores();
  const [stats, bestSellers, featured, newest] =
    stores.length > 0
      ? await Promise.all([
          getMarketplaceStats(stores.map((store) => store.id)),
          listMarketplaceBestSellers(stores),
          listMarketplaceFeatured(stores),
          listMarketplaceNewest(stores),
        ])
      : [EMPTY_STATS, [], [], []];

  const totalProducts = [...stats.storeCounts.values()].reduce(
    (sum, count) => sum + count,
    0,
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <section className="relative overflow-hidden rounded-2xl bg-brand-dark px-5 py-8 text-center sm:px-10 sm:py-10">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -end-8 -top-8 opacity-[0.08]"
        >
          <Logo markOnly className="h-32 w-32 sm:h-40 sm:w-40" />
        </span>
        <div className="relative">
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            {t("marketplace.headline")}
          </h1>
          <p className="mx-auto mt-2.5 max-w-xl text-sm leading-relaxed text-white/70 sm:text-base">
            {t("stores.intro")}
          </p>
          {stores.length > 0 ? (
            <p className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-white/55">
              <span>
                {t("marketplace.storesCount", { count: stores.length })}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {t("marketplace.productsCount", { count: totalProducts })}
              </span>
            </p>
          ) : null}
          <div className="mx-auto mt-5 max-w-xl">
            <SearchForm t={t} variant="hero" />
          </div>
        </div>
      </section>

      {stores.length === 0 ? (
        <div className="mt-8">
          <EmptyState title={t("stores.empty")} />
        </div>
      ) : (
        <>
          {stats.categories.length > 0 ? (
            <section aria-label={t("marketplace.categories")} className="mt-8">
              <SectionHeader
                title={t("marketplace.categories")}
                href="/stores/products"
                t={t}
              />
              <CategoryChips categories={stats.categories} t={t} showAll />
            </section>
          ) : null}

          <div className="mt-8 space-y-7">
            {/* Ranking global de vendas REAIS — sem "ver todos" de
                propósito: a listagem comum não tem ordenação por venda
                (não existe dado de ranking para ela), então o link
                mentiria sobre o destino. */}
            <ProductRail
              title={t("marketplace.bestSellers")}
              href={null}
              items={bestSellers}
              locale={locale}
              t={t}
              showUnits
            />
            <ProductRail
              title={t("stores.featured")}
              href="/stores/products"
              items={featured}
              locale={locale}
              t={t}
            />
            <ProductRail
              title={t("marketplace.newArrivals")}
              href="/stores/products?sort=newest"
              items={newest}
              locale={locale}
              t={t}
            />
          </div>

          <section aria-label={t("marketplace.stores")} className="mt-9">
            <SectionHeader title={t("marketplace.stores")} t={t} />
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {stores.map((store) => (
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
        </>
      )}
    </div>
  );
}
