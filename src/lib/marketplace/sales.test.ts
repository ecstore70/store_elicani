import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseMarketplaceSales } from "./sales.ts";

/**
 * Contrato do parser fail-closed do RPC `marketplace_products_by_sales`
 * (espelho da disciplina do `parseSalesSelection`): payload malformado →
 * linha descartada; a prateleira "mais vendidos" NUNCA renderiza item
 * sem dado de venda real nem esconde que o dado veio do banco.
 */

const validRow = {
  store_id: "s1",
  rank: 1,
  units: 7,
  currency: "MZN",
  id: "p1",
  category_id: "c1",
  name: "Camisa",
  description: "Algodão",
  price: 500,
  promo_price: 450,
  slug: "camisa",
  image_url: "https://cdn/x.jpg",
  is_available: true,
  is_featured: false,
  sort_order: 0,
  created_at: "2026-12-01T00:00:00+00:00",
};

describe("marketplace/sales — parser do RPC global", () => {
  it("payload válido → produtos com unidades e store nulo (join do chamador)", () => {
    const rows = parseMarketplaceSales([validRow]);
    assert.equal(rows.length, 1);
    const product = rows[0];
    assert.equal(product.id, "p1");
    assert.equal(product.store_id, "s1");
    assert.equal(product.units, 7);
    assert.equal(product.price, 500);
    assert.equal(product.promo_price, 450);
    assert.equal(product.slug, "camisa");
    // O RPC não embute a loja: nasce null e o chamador faz o join.
    assert.equal(product.store, null);
  });

  it("não-array, null e lixo → lista vazia (nunca exceção)", () => {
    assert.deepEqual(parseMarketplaceSales(null), []);
    assert.deepEqual(parseMarketplaceSales(undefined), []);
    assert.deepEqual(parseMarketplaceSales({}), []);
    assert.deepEqual(parseMarketplaceSales("[]"), []);
    assert.deepEqual(parseMarketplaceSales(42), []);
  });

  it("gate units: 0/negativo/ausente/inválido DESCARTA o item", () => {
    assert.deepEqual(parseMarketplaceSales([{ ...validRow, units: 0 }]), []);
    assert.deepEqual(parseMarketplaceSales([{ ...validRow, units: -3 }]), []);
    assert.deepEqual(parseMarketplaceSales([{ ...validRow, units: null }]), []);
    assert.deepEqual(
      parseMarketplaceSales([{ ...validRow, units: "7" }]), // string não vale
      [],
    );
  });

  it("campos obrigatórios ausentes → linha descartada (fail-closed)", () => {
    assert.deepEqual(parseMarketplaceSales([{ ...validRow, id: "" }]), []);
    assert.deepEqual(parseMarketplaceSales([{ ...validRow, name: null }]), []);
    assert.deepEqual(
      parseMarketplaceSales([{ ...validRow, store_id: undefined }]),
      [],
    );
    assert.deepEqual(parseMarketplaceSales([{ ...validRow, price: "500" }]), []);
    assert.deepEqual(
      parseMarketplaceSales([{ ...validRow, created_at: "" }]),
      [],
    );
  });

  it("campos opcionais aceitam null (promo/imagem/descrição/category)", () => {
    const rows = parseMarketplaceSales([
      {
        ...validRow,
        promo_price: null,
        image_url: null,
        description: null,
        category_id: null,
        slug: null,
        is_featured: null, // não é true → false honesto
      },
    ]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].promo_price, null);
    assert.equal(rows[0].image_url, null);
    assert.equal(rows[0].is_featured, false);
  });

  it("linha malformada no meio não derruba as válidas (e não passa lixo)", () => {
    const rows = parseMarketplaceSales([
      validRow,
      "garbage",
      null,
      { ...validRow, id: "p2", units: 0 }, // gate units
      { ...validRow, id: "p3", units: 2.6 },
    ]);
    assert.deepEqual(
      rows.map((row) => row.id),
      ["p1", "p3"],
    );
    assert.equal(rows[1].units, 3); // fracionado → arredondado p/ inteiro
  });
});
