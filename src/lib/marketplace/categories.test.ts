import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  aggregateMarketplaceCategories,
  countProductsByStore,
} from "./categories.ts";

/**
 * Contrato da agregação PURA de categorias do marketplace — categorias são
 * por loja (`UNIQUE(store_id, slug)`); aqui nasce a visão global sem
 * tabela nova. Determinístico: mesmos dados → mesma saída.
 */

const cat = (
  id: string,
  store_id: string,
  slug: string | null,
  name: string,
) => ({ id, store_id, slug, name });

const ref = (store_id: string, category_id: string | null) => ({
  store_id,
  category_id,
});

describe("marketplace/categories — agregação por slug", () => {
  it("mesmo slug em duas lojas vira UMA categoria (sem duplicar)", () => {
    const categories = [
      cat("c1", "s1", "roupas", "Roupas"),
      cat("c2", "s2", "roupas", "Roupas"),
    ];
    const products = [
      ref("s1", "c1"),
      ref("s1", "c1"),
      ref("s2", "c2"),
    ];
    const result = aggregateMarketplaceCategories(categories, products);
    assert.equal(result.length, 1);
    assert.equal(result[0].slug, "roupas");
    assert.equal(result[0].product_count, 3); // 2 + 1
    assert.equal(result[0].store_count, 2); // as duas lojas vendem
  });

  it("categoria sem slug público não gera URL (fora do índice)", () => {
    const result = aggregateMarketplaceCategories(
      [cat("c1", "s1", null, "Sem slug")],
      [ref("s1", "c1")],
    );
    assert.equal(result.length, 0);
  });

  it("slug sem NENHUM produto disponível sai do índice (nada de chip vazio)", () => {
    const result = aggregateMarketplaceCategories(
      [cat("c1", "s1", "vestidos", "Vestidos")],
      [], // sem produtos
    );
    assert.equal(result.length, 0);
  });

  it("produto de categoria DESATIVIDA/sem linha não conta (ref órfã)", () => {
    const result = aggregateMarketplaceCategories(
      [cat("c1", "s1", "sapatos", "Sapatos")],
      [ref("s1", "c-inexistente")], // category_id sem linha correspondente
    );
    assert.equal(result.length, 0);
  });

  it("nome mais frequente vence; empate → ordem lexicográfica (estável)", () => {
    const categories = [
      cat("c1", "s1", "calcados", "Calçados"),
      cat("c2", "s2", "calcados", "Calçados"),
      cat("c3", "s3", "calcados", "Zapatos"), // minoritário
    ];
    const products = [ref("s1", "c1"), ref("s2", "c2"), ref("s3", "c3")];
    const result = aggregateMarketplaceCategories(categories, products);
    assert.equal(result[0].name, "Calçados"); // 2 ocorrências > 1

    // empate 1×1 → lexicográfico
    const tie = aggregateMarketplaceCategories(
      [cat("c1", "s1", "x", "Beta"), cat("c2", "s2", "x", "Alfa")],
      [ref("s1", "c1"), ref("s2", "c2")],
    );
    assert.equal(tie[0].name, "Alfa");
  });

  it("ordena por contagem DESC → nome ASC (relevância real, sem aleatório)", () => {
    const categories = [
      cat("c1", "s1", "b", "Bebidas"),
      cat("c2", "s1", "a", "Alimentos"),
      cat("c3", "s2", "c", "Casa"),
    ];
    const products = [
      ref("s1", "c1"), // b: 1
      ref("s1", "c2"), // a: 1
      ref("s1", "c2"),
      ref("s2", "c3"), // c: 1
    ];
    const result = aggregateMarketplaceCategories(categories, products);
    assert.deepEqual(
      result.map((item) => item.slug),
      ["a", "b", "c"], // a=2 em primeiro; b e c empatadas em 1 → A,B,C... a < b < c
    );
    assert.equal(result[0].product_count, 2);
  });

  it("store_count = lojas que VENDEM o produto (não mera existência)", () => {
    const categories = [
      cat("c1", "s1", "livros", "Livros"),
      cat("c2", "s2", "livros", "Livros"),
    ];
    // só a loja s1 tem produto: s2 tem a categoria mas nada disponível
    const products = [ref("s1", "c1")];
    const result = aggregateMarketplaceCategories(categories, products);
    assert.equal(result[0].store_count, 1);
    assert.equal(result[0].product_count, 1);
  });
});

describe("marketplace/categories — contagem por loja", () => {
  it("conta produtos disponíveis por loja e ignora category_id nulo", () => {
    const counts = countProductsByStore([
      ref("s1", "c1"),
      ref("s1", null),
      ref("s1", "c2"),
      ref("s2", "c1"),
    ]);
    assert.equal(counts.get("s1"), 3);
    assert.equal(counts.get("s2"), 1);
    assert.equal(counts.get("s3"), undefined);
  });

  it("entrada vazia → mapa vazio (loja sem produto não mente com 0)", () => {
    assert.equal(countProductsByStore([]).size, 0);
  });
});
