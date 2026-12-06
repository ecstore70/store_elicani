import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { getMarketingUrl } from "@/lib/env";
import { fetchAllPages } from "@/lib/sitemap/paginate";
import { createPublicClient } from "@/lib/supabase/public";
import {
  categoryCanonicalUrl,
  productCanonicalUrl,
  storeCanonicalUrl,
  storeSubpageCanonicalUrl,
} from "@/lib/stores/metadata";

/**
 * Sitemap público — home + diretório /stores da plataforma, lojas ATIVAS,
 * seus documentos publicados, CATEGORIAS ativas e produtos.
 *
 * - Tempo de requisição via `connection()`: lojas/products/categories
 *   mudam a qualquer momento (criação, desativação, novos itens), então o
 *   XML é gerado a cada requisição — sem rebuild e sem servir URLs
 *   obsoletas.
 * - O RLS público já restringe produtos/categorias a lojas ativas; o
 *   filtro extra por `store_id` garante que uma consulta parcial nunca
 *   vaze URL de loja desativada.
 * - Se a consulta falhar (rede/RLS), o sitemap ainda entrega a home — um
 *   erro transitório nunca pode quebrar o Search Console.
 * - Cada seção é lida PAGINADA (`fetchAllPages` + `.range()` + ordem por
 *   `id`): o PostgREST pode limitar silenciosamente o nº de linhas de uma
 *   resposta e uma query só sairia TRUNCADA sem erro — ver
 *   src/lib/sitemap/paginate.ts (limites explícitos + teto documentado).
 *
 * URLs: SEMPRE pelos builders de stores/metadata.ts (fonte única da
 * fórmula canônica — canônica, OG e sitemap nunca divergem): loja =
 * subdomínio real (`{slug}.elicani.site`, cuja raiz o proxy reescreve
 * para /store/[slug]); documentos/produtos/categorias = caminho absoluto
 * `/store/{slug}/…` que funciona no subdomínio E no domínio principal.
 * A fórmula do segmento final é `slug ?? id` (UUID como fallback).
 *
 * Com `cacheComponents`, o comportamento por-requisição vem de
 * `connection()` (segment config `dynamic = "force-dynamic"` não é
 * permitido): a rota não é pré-renderizada e reflete altas/desativações
 * sem rebuild.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection(); // só a partir daqui, em tempo de requisição
  const marketingUrl = getMarketingUrl().replace(/\/+$/, "");

  const entries: MetadataRoute.Sitemap = [
    {
      // Sem lastModified: a landing não tem data de conteúdo estável e um
      // "now" por requisição mentiria para o crawler ("muda sempre").
      url: marketingUrl,
      changeFrequency: "weekly",
      priority: 1,
    },
    // Documentos legais da PLATAFORMA — páginas estáticas de conteúdo,
    // mesmo racional da landing (sem lastModified). Só entram URLs que
    // existem de fato (as rotas são publicadas no build). O diretório
    // /stores é a ponte crawlável plataforma → lojas (sitemaps não são
    // a única relação) — muda quando lojas entram/saem, por isso
    // lastModified também fica de fora (sem data de conteúdo estável).
    {
      url: `${marketingUrl}/stores`,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    },
    // Listagem do MARKETPLACE (agregação de catálogos) — página real de
    // conteúdo, rota publicada no build. `/stores/search` fica de fora
    // (noindex,follow) e as categorias do marketplace entram pela seção
    // dinâmica lá embaixo (só as que têm produto).
    {
      url: `${marketingUrl}/stores/products`,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    },
    {
      url: `${marketingUrl}/terms`,
      changeFrequency: "yearly" as const,
      priority: 0.5,
    },
    {
      url: `${marketingUrl}/privacy`,
      changeFrequency: "yearly" as const,
      priority: 0.5,
    },
    {
      url: `${marketingUrl}/faq`,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    },
  ];

  try {
    const supabase = createPublicClient();
    // Paginação explícita por seção (fetchAllPages): o PostgREST pode
    // limitar silenciosamente o nº de linhas de uma resposta e uma query
    // só sairia TRUNCADA sem nenhum erro. `.order("id")` em todas as
    // seções torna o OFFSET determinístico. Erro em qualquer página
    // descarta a seção inteira (all-or-nothing, como antes) — menos a
    // loja, que propaga e cai no fallback home-only.
    const [stores, products, faqItems, categories] = await Promise.all([
      fetchAllPages((from, to) =>
        supabase
          .from("stores")
          // `marketplace_enabled` alimenta a seção de categorias do
          // marketplace (3.º estado de publicação) — sem query extra.
          .select(
            "id, slug, updated_at, terms, privacy_policy, marketplace_enabled",
          )
          .eq("is_active", true)
          .order("id")
          .range(from, to),
      ),
      // RLS pública = só produtos de lojas ATIVAS; falha → segue sem as
      // URLs de produto (e sem categorias do marketplace — que precisam
      // do gate de produto disponível para nunca publicar URL 404).
      fetchAllPages((from, to) =>
        supabase
          .from("products")
          .select("id, store_id, slug, updated_at, category_id, is_available")
          .order("id")
          .range(from, to),
      ).catch(() => null),
      // RLS pública = só itens de lojas ATIVAS (nenhuma URL de loja
      // inativada vaza para cá). Falha → segue sem as URLs de FAQ.
      fetchAllPages((from, to) =>
        supabase
          .from("store_faq_items")
          .select("store_id, updated_at")
          .order("id")
          .range(from, to),
      ).catch(() => null),
      // RLS pública = só categorias de lojas ATIVAS; o filtro is_active
      // é redundante de propósito (inativa some da vitrine e do sitemap).
      // Falha → segue sem as URLs de categoria.
      fetchAllPages((from, to) =>
        supabase
          .from("categories")
          .select("id, store_id, slug, updated_at")
          .eq("is_active", true)
          .order("id")
          .range(from, to),
      ).catch(() => null),
    ]);

    const slugByStoreId = new Map(
      stores.map((store) => [store.id, store.slug] as const),
    );

    const storeEntries: MetadataRoute.Sitemap = stores.map((store) => ({
      url: storeCanonicalUrl(store.slug),
      lastModified: new Date(store.updated_at),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    }));

    // Páginas de documento da loja — SÓ com conteúdo publicado (URL sem
    // conteúdo é 404 e nunca entra no sitemap). FAQ: presença e
    // lastModified vêm dos itens (edição mais recente da loja).
    const faqByStoreId = new Map<string, string>();
    if (faqItems) {
      for (const item of faqItems) {
        const previous = faqByStoreId.get(item.store_id);
        if (!previous || item.updated_at > previous) {
          faqByStoreId.set(item.store_id, item.updated_at);
        }
      }
    }

    const policyEntries: MetadataRoute.Sitemap = [];
    for (const store of stores) {
      if (store.terms) {
        policyEntries.push({
          url: storeSubpageCanonicalUrl(store.slug, "terms"),
          lastModified: new Date(store.updated_at),
          changeFrequency: "monthly" as const,
          priority: 0.5,
        });
      }
      if (store.privacy_policy) {
        policyEntries.push({
          url: storeSubpageCanonicalUrl(store.slug, "privacy"),
          lastModified: new Date(store.updated_at),
          changeFrequency: "monthly" as const,
          priority: 0.5,
        });
      }
      const faqUpdated = faqByStoreId.get(store.id);
      if (faqUpdated) {
        policyEntries.push({
          url: storeSubpageCanonicalUrl(store.slug, "faq"),
          lastModified: new Date(faqUpdated),
          changeFrequency: "monthly" as const,
          priority: 0.5,
        });
      }
    }

    // Categorias ativas — mesma fórmula da canônica/OG. Loja inativa ou
    // ausente → fora do sitemap (slugByStoreId não a conhece).
    const categoryEntries: MetadataRoute.Sitemap = [];
    if (categories) {
      for (const category of categories) {
        const slug = slugByStoreId.get(category.store_id);
        if (!slug) continue;
        categoryEntries.push({
          url: categoryCanonicalUrl(slug, category.slug ?? category.id),
          lastModified: new Date(category.updated_at),
          changeFrequency: "weekly" as const,
          priority: 0.7,
        });
      }
    }

    const productEntries: MetadataRoute.Sitemap = [];
    if (products) {
      for (const product of products) {
        const slug = slugByStoreId.get(product.store_id);
        if (!slug) continue; // loja inativa ou ausente → fora do sitemap
        productEntries.push({
          // Segmento final = slug, UUID só como fallback (produto sem
          // slug ASCII) — mesma fórmula da canônica/OG.
          url: productCanonicalUrl(slug, product.slug ?? product.id),
          lastModified: new Date(product.updated_at),
          changeFrequency: "weekly" as const,
          priority: 0.6,
        });
      }
    }

    // ── Categorias do MARKETPLACE (agregação /stores/*) ────────────────
    // Reusa as DUAS listas já paginadas (nenhuma query nova): categorias
    // das lojas ELEGÍVEIS (3.º estado) + gate de produto DISPONÍVEL —
    // a página de categoria responde 404 sem produto, então o sitemap
    // nunca publica aquela URL. Dedupe por slug (categorias são por loja;
    // mesmo slug em duas lojas = UMA URL agregada). Sem lastModified:
    // a página agrega N lojas — não existe uma data honesta por item.
    const marketplaceStoreIds = new Set(
      stores
        .filter((store) => store.marketplace_enabled)
        .map((store) => store.id),
    );
    const marketplaceCategoryEntries: MetadataRoute.Sitemap = [];
    if (products) {
      const categoryIdsWithProduct = new Set(
        products
          .filter((product) => product.is_available && product.category_id)
          .map((product) => product.category_id),
      );
      const seenSlugs = new Set<string>();
      for (const category of categories ?? []) {
        if (!category.slug) continue; // sem slug → sem URL (UUID fora)
        if (!marketplaceStoreIds.has(category.store_id)) continue;
        if (!categoryIdsWithProduct.has(category.id)) continue;
        if (seenSlugs.has(category.slug)) continue;
        seenSlugs.add(category.slug);
        marketplaceCategoryEntries.push({
          url: `${marketingUrl}/stores/categories/${category.slug}`,
          changeFrequency: "weekly" as const,
          priority: 0.7,
        });
      }
    }

    entries.push(
      ...storeEntries,
      ...policyEntries,
      ...categoryEntries,
      ...productEntries,
      ...marketplaceCategoryEntries,
    );
  } catch {
    // Rede/RLS fora do ar: mantém ao menos a home no sitemap.
  }

  return entries;
}
