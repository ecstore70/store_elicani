import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

/**
 * Contrato do SISTEMA ÚNICO de apresentação de imagem de produto — lê as
 * fontes (o runner não parseia JSX) e garante, como regressão, que:
 *
 *   • marketplace, carril marketing e card da vitrine passam TODOS pelo
 *     `ProductImageFrame` (nenhum reimplementa encaixe/lógica de imagem);
 *   • as classes legadas que causavam "foto pequena em caixa grande"
 *     (`object-contain p-…` + `aspect-[4/3]` + fundo branco puro) não
 *     voltam aos cards;
 *   • a moldura delega a imagem ao `SmartFitImage` e este está ligado à
 *     engine pura (`analyzeContentBounds` + `computeSmartFit`);
 *   • o preview do editor usa o MESMO componente real (nada de preview
 *     paralelo) e expõe só os 3 modos — sem controles técnicos x/y/scale.
 */

const HERE = path.dirname(fileURLToPath(import.meta.url));

function read(relative: string): string {
  return readFileSync(path.join(HERE, relative), "utf8");
}

const CARDS: Array<{ name: string; source: string }> = [
  { name: "marketplace card", source: read("../marketplace/product-card.tsx") },
  { name: "carril marketing", source: read("../marketing/product-rail.tsx") },
  { name: "card da vitrine", source: read("../storefront/product-card.tsx") },
];

describe("apresentação única — os 3 cards usam o mesmo sistema", () => {
  for (const card of CARDS) {
    it(`${card.name}: renderiza via ProductImageFrame`, () => {
      assert.match(
        card.source,
        /<ProductImageFrame[\s>]/,
        "card não delega a imagem ao ProductImageFrame",
      );
    });

    it(`${card.name}: sem legado contain+padded (foto pequena em caixa)`, () => {
      assert.ok(
        !card.source.includes("object-contain p-"),
        "classe legada `object-contain p-…` voltou ao card",
      );
      assert.ok(
        !card.source.includes('aspect-[4/3]'),
        "moldura legada `aspect-[4/3]` voltou ao card",
      );
    });
  }
});

describe("apresentação única — cadeia engine → moldura → card", () => {
  const frame = read("./product-image-frame.tsx");
  const smart = read("./smart-fit-image.tsx");

  it("moldura delega a imagem ao SmartFitImage (nenhuma lógica própria)", () => {
    assert.match(frame, /<SmartFitImage[\s>]/);
    assert.match(frame, /overflow-hidden/);
    // Superfície near-white tokenizada (nem branco puro nem cinza escuro).
    assert.match(frame, /bg-brand-background/);
  });

  it("SmartFitImage liga a engine pura + fallback CORS graceful", () => {
    assert.match(smart, /analyzeContentBounds/);
    assert.match(smart, /computeSmartFit/);
    assert.match(smart, /crossOrigin/);
    assert.match(smart, /onError/);
    // Imagem sempre com lazy/decode assíncrono (perf da grade).
    assert.match(smart, /loading="lazy"/);
    assert.match(smart, /decoding="async"/);
  });
});

describe("apresentação única — preview do editor é o componente real", () => {
  const form = read("../products/product-form.tsx");

  it("preview usa ProductImageFrame com o modo escolhido", () => {
    assert.match(form, /<ProductImageFrame[\s>]/);
    assert.match(form, /mode=\{presentation\}/);
  });

  it("expõe só os 3 modos (nenhum controle técnico)", () => {
    assert.match(form, /IMAGE_PRESENTATION_MODES\.map/);
    assert.match(form, /name="image_presentation"/);
    // Sem crop/x/y/scale — o brief proíbe controles de posicionamento.
    for (const forbidden of [
      'name="scale"',
      'name="crop"',
      'name="offset_x"',
      'name="offset_y"',
      'type="range"',
    ]) {
      assert.ok(
        !form.includes(forbidden),
        `controle proibido presente no formulário: ${forbidden}`,
      );
    }
  });
});
