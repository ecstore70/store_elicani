import type { Metadata } from "next";
// Relativa com extensão (estilo de ./resolve.ts): os testes rodam em
// node --test puro, sem o resolver de aliases do bundler.
import { productSlugOrId } from "../catalog/product-slug.ts";
import { categorySlugOrId } from "../catalog/category-slug.ts";
import { BRAND_ASSET_VERSION } from "../brand/version.ts";
import type { PublicStore } from "./types";
import { storePublicUrl } from "./resolve.ts";

/**
 * Hierarquia de identidade da plataforma — cada nível tem os SEUS assets e
 * metadados, e nenhum nível sobrescreve o outro:
 *
 *   ELICANI (plataforma)  →  CATÁLOGO/LOJA  →  PRODUTO
 *
 * Fonte única de verdade desta resolução (testada em metadata.test.ts):
 *
 *  • favicon da página   → favicon_url → logo_url → herda os ícones da
 *                          plataforma (root layout). `null` aqui significa
 *                          EXPLICITAMENTE "herdar a plataforma" — nunca
 *                          devolvemos uma URL de plataforma a partir do
 *                          nível da loja (o root layout é quem a declara).
 *  • og:image da loja    → banner_url (capa/thumbnail) → logo_url →
 *                          og:image da plataforma.
 *  • og:image do produto → imagem primária do produto (products.image_url,
 *                          espelho da primeira mídia) → capa/logo da loja →
 *                          og:image da plataforma.
 *  • títulos             → loja = nome da loja (absoluto, sem template
 *                          "%s · Elicani"); categoria = "Categoria · Loja"
 *                          (contexto do comerciante); produto =
 *                          "Produto · Loja".
 *  • canonical           → URL de subdomínio preferida, idêntica à do
 *                          sitemap (evita divergência canônico/sitemap).
 *
 * Assets versionados com `?v={updated_at}`: browsers e crawlers cacheiam
 * ícones/OG com agressividade por host — muda o branding, muda a URL.
 *
 * Nada aqui lê banco: o chamador (generateMetadata) já resolveu a loja sob
 * RLS, keyed por slug/id — um catálogo nunca herda assets de outro.
 */

/** OG social da plataforma — último fallback de qualquer nível. */
export const PLATFORM_OG_IMAGE = "/brand/elicani-og.png";

/**
 * Descrição institucional da plataforma — fonte ÚNICA para o metadata do
 * root layout (description/openGraph/twitter) e para o JSON-LD da landing:
 * os dois sinais nunca podem divergir.
 */
export const PLATFORM_DESCRIPTION =
  "Elicani gives your business its own storefront. Products, customers and orders in one place — in any currency.";

/**
 * Ícones da plataforma, declarados como OBJECTO METADATA no root layout
 * (e não como file-conventions em `src/app/`): o Next injeta file-
 * conventions com prioridade absoluta e as anteponem às do segmento filho —
 * o favicon do comerciante perderia sempre para o da plataforma. Com
 * objetos metadata vale a regra normal de merge dos segmentos (o filho
 * substitui o pai), que é exatamente a hierarquia desejada.
 *
 * `/favicon.ico` vive em `public/` (fora de `src/app/`) para continuar
 * respondendo pedidos diretos de crawlers/clients legados SEM gerar uma
 * declaração automática no <head>.
 */
export const PLATFORM_ICONS: NonNullable<Metadata["icons"]> = {
  // `?v=` = BRAND_ASSET_VERSION: muda a marca, muda o URL e nenhum
  // browser/crawler serve bytes antigos do cache (ver lib/brand/version.ts).
  icon: [
    {
      url: `/favicon.ico?v=${BRAND_ASSET_VERSION}`,
      type: "image/x-icon",
      sizes: "any",
    },
    {
      url: `/brand/elicani-favicon.svg?v=${BRAND_ASSET_VERSION}`,
      type: "image/svg+xml",
      sizes: "any",
    },
  ],
  apple: [
    {
      url: `/brand/elicani-apple-icon.png?v=${BRAND_ASSET_VERSION}`,
      type: "image/png",
      sizes: "180x180",
    },
  ],
};

/** Teto de meta description (SERP) — corte em fronteira de palavra. */
const META_DESCRIPTION_MAX = 160;

/** Loja com os campos de identidade usados na resolução. */
export type StoreIdentity = Pick<
  PublicStore,
  | "name"
  | "slug"
  | "description"
  | "logo_url"
  | "favicon_url"
  | "banner_url"
  | "updated_at"
>;

/** Produto com os campos usados na resolução de metadados. */
export type ProductIdentity = {
  id: string;
  slug?: string | null;
  name: string;
  description: string | null;
  image_url: string | null;
};

/** Categoria com os campos usados na resolução de metadados. */
export type CategoryIdentity = {
  id: string;
  slug?: string | null;
  name: string;
};

type IconDescriptor = { url: string; type?: string; sizes?: string };
type OgImage = { url: string; alt: string };

/**
 * Meta description: conteúdo do comerciante truncado ao teto da SERP
 * (palavra inteira quando possível), com fallback explícito do nível.
 */
export function truncateMetaDescription(
  text: string | null | undefined,
  fallback: string,
): string {
  const value = text?.trim();
  if (!value) return fallback;
  if (value.length <= META_DESCRIPTION_MAX) return value;

  const cut = value.slice(0, META_DESCRIPTION_MAX - 1);
  const boundary = cut.lastIndexOf(" ");
  const head = boundary >= META_DESCRIPTION_MAX / 2 ? cut.slice(0, boundary) : cut;
  return `${head.replace(/[\s,.;:–—-]+$/, "")}…`;
}

/**
 * Versiona um URL de asset com o `updated_at` da loja — o mesmo branding
 * trocado gera URL novo e o cache (browser/crawler) não serve o antigo.
 */
export function withAssetVersion(url: string, version: string): string {
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}v=${encodeURIComponent(version)}`;
}

/** URL canônica da loja — mesma forma do sitemap (subdomínio preferido). */
export function storeCanonicalUrl(slug: string): string {
  return storePublicUrl(slug);
}

/**
 * URL canônica do produto — `/store/{slug}/products/{id-ou-slug}` no
 * subdomínio. O segmento final é o SLUG quando existe (UUID só como
 * fallback): mesma fórmula de cards, canônica, OG e sitemap.
 */
export function productCanonicalUrl(slug: string, idOrSlug: string): string {
  return `${storePublicUrl(slug)}/store/${slug}/products/${idOrSlug}`;
}

/**
 * URL canônica de categoria — `/store/{slug}/categories/{id-ou-slug}` no
 * subdomínio. O segmento final é o SLUG quando existe (UUID só como
 * fallback): mesma fórmula de chips, breadcrumb, OG e sitemap.
 */
export function categoryCanonicalUrl(slug: string, idOrSlug: string): string {
  return `${storePublicUrl(slug)}/store/${slug}/categories/${idOrSlug}`;
}

/**
 * URL canônica de subpágina de loja (`terms`, `privacy`, `faq`) — mesma
 * forma do produto: caminho absoluto no subdomínio da PRÓPRIA loja, com
 * o prefixo `/store/{slug}` obrigatório (evita colidir com as rotas de
 * plataforma em qualquer host).
 */
export function storeSubpageCanonicalUrl(slug: string, subpath: string): string {
  return `${storePublicUrl(slug)}/store/${slug}/${subpath}`;
}

/** Tipo MIME deduzido da extensão — só quando é inequívoco. */
function guessImageType(url: string): string | undefined {
  const path = url.split(/[?#]/)[0].toLowerCase();
  if (path.endsWith(".svg")) return "image/svg+xml";
  if (path.endsWith(".ico")) return "image/x-icon";
  if (path.endsWith(".png")) return "image/png";
  if (path.endsWith(".jpg") || path.endsWith(".jpeg")) return "image/jpeg";
  if (path.endsWith(".webp")) return "image/webp";
  return undefined;
}

function iconDescriptor(url: string): IconDescriptor {
  const type = guessImageType(url);
  // SVG/ICO são escaláveis — `sizes="any"` descreve bem ambos.
  const sizes =
    type === "image/svg+xml" || type === "image/x-icon" ? "any" : undefined;
  return { url, ...(type ? { type } : {}), ...(sizes ? { sizes } : {}) };
}

/**
 * Favicon do catálogo: `favicon_url` → `logo_url` → `null`
 * (a página herda os ícones da plataforma no root layout).
 */
export function resolveStoreIconUrl(
  store: Pick<StoreIdentity, "favicon_url" | "logo_url" | "updated_at">,
): string | null {
  const candidate = store.favicon_url?.trim() || store.logo_url?.trim();
  return candidate ? withAssetVersion(candidate, store.updated_at) : null;
}

/** Entrada `icons` para a página da loja — só quando ela tem branding. */
export function resolveStoreIcons(
  store: Pick<StoreIdentity, "favicon_url" | "logo_url" | "updated_at">,
): NonNullable<Metadata["icons"]> | undefined {
  const url = resolveStoreIconUrl(store);
  if (!url) return undefined; // sem branding → herda a plataforma
  const entry = iconDescriptor(url);
  return { icon: [entry], apple: [entry] };
}

/** og:image da loja: capa → logo → OG da plataforma (nunca vazio). */
export function resolveStoreOgImages(store: StoreIdentity): OgImage[] {
  const banner = store.banner_url?.trim();
  const logo = store.logo_url?.trim();
  const merchant = banner || logo;
  if (merchant) {
    return [
      {
        url: withAssetVersion(merchant, store.updated_at),
        alt: store.name,
      },
    ];
  }
  return [{ url: PLATFORM_OG_IMAGE, alt: "Elicani" }];
}

/** og:image do produto: imagem primária → capa/logo da loja → plataforma. */
export function resolveProductOgImages(
  store: StoreIdentity,
  product: ProductIdentity,
): OgImage[] {
  const image = product.image_url?.trim();
  if (image) return [{ url: image, alt: product.name }];

  const banner = store.banner_url?.trim();
  const logo = store.logo_url?.trim();
  const merchant = banner || logo;
  if (merchant) {
    return [
      {
        url: withAssetVersion(merchant, store.updated_at),
        alt: store.name,
      },
    ];
  }
  return [{ url: PLATFORM_OG_IMAGE, alt: "Elicani" }];
}

/**
 * Metadados do nível CATÁLOGO/LOJA. Título absoluto (o template
 * "%s · Elicani" do root é só para páginas da plataforma) e `siteName` =
 * nome da loja — a identidade social é do comerciante.
 */
export function buildStoreMetadata(store: StoreIdentity): Metadata {
  const description = truncateMetaDescription(
    store.description,
    `${store.name} on Elicani`,
  );
  const canonical = storeCanonicalUrl(store.slug);
  const images = resolveStoreOgImages(store);
  const icons = resolveStoreIcons(store);

  return {
    title: { absolute: store.name },
    description,
    alternates: { canonical },
    ...(icons ? { icons } : {}),
    openGraph: {
      type: "website",
      siteName: store.name,
      title: store.name,
      description,
      url: canonical,
      images,
    },
    twitter: {
      card: "summary_large_image",
      title: store.name,
      description,
      images: images.map((image) => image.url),
    },
  };
}

/**
 * Metadados de SUBPÁGINA de loja (`terms`, `privacy`, `faq`). Título
 * absoluto "{Título} · {Loja}" (nunca o template da plataforma),
 * canonical no subdomínio PRÓPRIO com o prefixo `/store/{slug}` — mesma
 * fórmula do produto — e ícones/OG/twitter resolvidos pela identidade
 * da loja dona da página (nenhum asset da plataforma entra aqui).
 */
export function buildStoreSubpageMetadata(
  store: StoreIdentity,
  title: string,
  subpath: string,
): Metadata {
  const description = truncateMetaDescription(
    store.description,
    `${title} — ${store.name}`,
  );
  const canonical = storeSubpageCanonicalUrl(store.slug, subpath);
  const images = resolveStoreOgImages(store);
  const icons = resolveStoreIcons(store);

  return {
    title: { absolute: title },
    description,
    alternates: { canonical },
    ...(icons ? { icons } : {}),
    openGraph: {
      type: "website",
      siteName: store.name,
      title,
      description,
      url: canonical,
      images,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: images.map((image) => image.url),
    },
  };
}

/**
 * Metadados do nível PRODUTO. Título "Produto · Loja" (produto + contexto
 * do comerciante, como pedido para resultados de busca) e favicon/ícones
 * resolvidos pela identidade da loja dona do produto — o produto nunca
 * tem asset próprio de favicon.
 */
export function buildProductMetadata(
  store: StoreIdentity,
  product: ProductIdentity,
): Metadata {
  const title = `${product.name} · ${store.name}`;
  const description = truncateMetaDescription(
    product.description,
    `${product.name} — ${store.name}`,
  );
  const canonical = productCanonicalUrl(
    store.slug,
    productSlugOrId(product),
  );
  const images = resolveProductOgImages(store, product);
  const icons = resolveStoreIcons(store);

  return {
    title: { absolute: title },
    description,
    alternates: { canonical },
    ...(icons ? { icons } : {}),
    openGraph: {
      type: "website",
      siteName: store.name,
      title,
      description,
      url: canonical,
      images,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: images.map((image) => image.url),
    },
  };
}

/**
 * Metadados do nível CATEGORIA. Título absoluto "{Categoria} · {Loja}"
 * (contexto do comerciante, nunca o template da plataforma), canonical no
 * subdomínio PRÓPRIO com o prefixo `/store/{slug}/categories/…` — mesma
 * fórmula do produto — e ícones/OG/twitter resolvidos pela identidade da
 * loja dona (nenhum asset da plataforma entra aqui).
 *
 * Categorias não têm descrição própria: o fallback "{Categoria} — {Loja}"
 * é ÚNICO por categoria (nunca repete a meta description da home da loja).
 */
export function buildCategoryMetadata(
  store: StoreIdentity,
  category: CategoryIdentity,
): Metadata {
  const title = `${category.name} · ${store.name}`;
  const description = truncateMetaDescription(
    null,
    `${category.name} — ${store.name}`,
  );
  const canonical = categoryCanonicalUrl(
    store.slug,
    categorySlugOrId(category),
  );
  const images = resolveStoreOgImages(store);
  const icons = resolveStoreIcons(store);

  return {
    title: { absolute: title },
    description,
    alternates: { canonical },
    ...(icons ? { icons } : {}),
    openGraph: {
      type: "website",
      siteName: store.name,
      title,
      description,
      url: canonical,
      images,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: images.map((image) => image.url),
    },
  };
}
