import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  emptyMarketplaceFilters,
  marketplacePageCount,
  marketplaceQueryString,
  parseCountryCode,
  parseMarketplaceFilters,
  parseMarketplacePage,
  parseMarketplaceSort,
  parsePriceBound,
  sanitizeSearchQuery,
} from "./search-params.ts";

/**
 * Contrato da camada PURA de parâmetros do marketplace — as rotas usam
 * forms GET nativos (zero JS) e toda interpretação da URL acontece aqui:
 * valor inválido vira DEFAULT (nunca exceção para o visitante), `q` nunca
 * vaza sintaxe do PostgREST e os links de paginação preservam filtro.
 */

describe("marketplace/search-params — parse de URL", () => {
  it("sort: aceita os 4 valores conhecidos, qualquer outro vira recommended", () => {
    assert.equal(parseMarketplaceSort("newest"), "newest");
    assert.equal(parseMarketplaceSort("price-asc"), "price-asc");
    assert.equal(parseMarketplaceSort("price-desc"), "price-desc");
    assert.equal(parseMarketplaceSort("recommended"), "recommended");
    // fora do conjunto → default (nunca erro)
    assert.equal(parseMarketplaceSort("popularity"), "recommended");
    assert.equal(parseMarketplaceSort(""), "recommended");
    assert.equal(parseMarketplaceSort(undefined), "recommended");
    assert.equal(parseMarketplaceSort(["newest"]), "recommended");
  });

  it("page: inteiro ≥ 1; lixo, zero, negativo e fração caem para 1", () => {
    assert.equal(parseMarketplacePage("3"), 3);
    assert.equal(parseMarketplacePage("1"), 1);
    assert.equal(parseMarketplacePage("0"), 1);
    assert.equal(parseMarketplacePage("-2"), 1);
    assert.equal(parseMarketplacePage("2.9"), 2); // parseInt corta a fração
    assert.equal(parseMarketplacePage("abc"), 1);
    assert.equal(parseMarketplacePage(undefined), 1);
    assert.equal(parseMarketplacePage("99999999"), 10_000); // teto sanatório
  });

  it("preço: número finito ≥ 0 (aceita vírgula), o resto vira null", () => {
    assert.equal(parsePriceBound("150"), 150);
    assert.equal(parsePriceBound("12,50"), 12.5);
    assert.equal(parsePriceBound("0"), 0);
    assert.equal(parsePriceBound(""), null);
    assert.equal(parsePriceBound(null), null);
    assert.equal(parsePriceBound("abc"), null);
    assert.equal(parsePriceBound("-5"), null);
    assert.equal(parsePriceBound("Infinity"), null);
    assert.equal(parsePriceBound("999999999999"), null); // acima do teto
  });

  it("q: remove sintaxe do or=/ilike, colapsa espaços, corta no teto", () => {
    assert.equal(sanitizeSearchQuery("  camisa  preta "), "camisa preta");
    // caracteres que quebrariam o filtro `or=` ou ampliariam o ilike
    assert.equal(
      sanitizeSearchQuery("a,b(c)d'e\"f*g%h_i\\j"),
      "a b c d e f g h i j",
    );
    assert.equal(sanitizeSearchQuery("   "), null);
    assert.equal(sanitizeSearchQuery(""), null);
    assert.equal(sanitizeSearchQuery(undefined), null);
    assert.equal(sanitizeSearchQuery(42), null);
    const long = "x".repeat(200);
    assert.equal(sanitizeSearchQuery(long)?.length, 80);
  });

  it("country: ISO alpha-2 conhecido em maiúsculas, o resto null", () => {
    assert.equal(parseCountryCode("mz"), "MZ");
    assert.equal(parseCountryCode(" pt "), "PT");
    assert.equal(parseCountryCode("ZZ"), null); // não existe
    assert.equal(parseCountryCode("MOZ"), null); // alpha-3 não vale
    assert.equal(parseCountryCode(""), null);
    assert.equal(parseCountryCode(undefined), null);
  });
});

describe("marketplace/search-params — filtros completos", () => {
  it("default: tudo vazio, recommended, página 1", () => {
    assert.deepEqual(parseMarketplaceFilters({}), emptyMarketplaceFilters());
    const filters = parseMarketplaceFilters({});
    assert.equal(filters.categorySlug, null);
    assert.equal(filters.storeSlug, null);
    assert.equal(filters.q, null);
    assert.equal(filters.context.country, null);
    assert.equal(filters.minPrice, null);
    assert.equal(filters.maxPrice, null);
    assert.equal(filters.sort, "recommended");
    assert.equal(filters.page, 1);
  });

  it("lê os 8 parâmetros da URL (arrays usam o primeiro valor)", () => {
    const filters = parseMarketplaceFilters({
      category: "roupas",
      store: "atelier",
      q: " camisa ",
      country: "mz",
      min: "10",
      max: "99,5",
      sort: "price-asc",
      page: "2",
    });
    assert.equal(filters.categorySlug, "roupas");
    assert.equal(filters.storeSlug, "atelier");
    assert.equal(filters.q, "camisa");
    assert.equal(filters.context.country, "MZ");
    assert.equal(filters.minPrice, 10);
    assert.equal(filters.maxPrice, 99.5);
    assert.equal(filters.sort, "price-asc");
    assert.equal(filters.page, 2);
  });

  it("intervalo impossível (min > max) descarta OS DOIS preços", () => {
    const filters = parseMarketplaceFilters({ min: "100", max: "10" });
    assert.equal(filters.minPrice, null);
    assert.equal(filters.maxPrice, null);
    // min válido + max inválido → só o válido sobrevive
    const partial = parseMarketplaceFilters({ min: "10", max: "abc" });
    assert.equal(partial.minPrice, 10);
    assert.equal(partial.maxPrice, null);
  });

  it("localização: region/city ficam declarados e NUNCA aplicados (sem geo-ranking)", () => {
    const filters = parseMarketplaceFilters({ country: "mz" });
    assert.equal(filters.context.country, "MZ");
    assert.equal(filters.context.region, null);
    assert.equal(filters.context.city, null);
  });
});

describe("marketplace/search-params — links (query string)", () => {
  it("default gera string vazia (URL limpa)", () => {
    assert.equal(marketplaceQueryString(emptyMarketplaceFilters()), "");
  });

  it("preserva os filtros ativos e omite defaults", () => {
    const filters = parseMarketplaceFilters({
      category: "roupas",
      sort: "price-asc",
      page: "3",
    });
    assert.equal(
      marketplaceQueryString(filters),
      "?category=roupas&sort=price-asc&page=3",
    );
  });

  it("overrides trocam UM filtro sem perder os demais (paginação)", () => {
    const filters = parseMarketplaceFilters({
      category: "roupas",
      country: "mz",
      min: "5",
    });
    assert.equal(
      marketplaceQueryString(filters, { page: 2 }),
      "?category=roupas&country=MZ&min=5&page=2",
    );
    // limpar a página (chips) mantém o resto
    assert.equal(
      marketplaceQueryString(filters, { page: 1 }),
      "?category=roupas&country=MZ&min=5",
    );
  });

  it("total de páginas: teto de itens, nunca 0", () => {
    assert.equal(marketplacePageCount(0), 1);
    assert.equal(marketplacePageCount(24), 1);
    assert.equal(marketplacePageCount(25), 2);
    assert.equal(marketplacePageCount(48), 2);
  });
});
