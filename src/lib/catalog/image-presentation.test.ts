import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  analyzeContentBounds,
  computeSmartFit,
  DEFAULT_IMAGE_PRESENTATION,
  IMAGE_PRESENTATION_MODES,
  imageFitClass,
  MAX_ZOOM,
  normalizeImagePresentation,
  smartFitStyle,
} from "./image-presentation.ts";

/** RGBA sólido + retângulo de conteúdo (fundo transparente opcional). */
function fixture(
  width: number,
  height: number,
  background: readonly [number, number, number, number],
  contentRect: {
    x: number;
    y: number;
    width: number;
    height: number;
    rgba: readonly [number, number, number, number];
  } | null,
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = background[0];
    data[i + 1] = background[1];
    data[i + 2] = background[2];
    data[i + 3] = background[3];
  }
  if (contentRect) {
    for (let y = contentRect.y; y < contentRect.y + contentRect.height; y++) {
      for (let x = contentRect.x; x < contentRect.x + contentRect.width; x++) {
        const i = (y * width + x) * 4;
        data[i] = contentRect.rgba[0];
        data[i + 1] = contentRect.rgba[1];
        data[i + 2] = contentRect.rgba[2];
        data[i + 3] = contentRect.rgba[3];
      }
    }
  }
  return data;
}

describe("image-presentation — whitelist de modos", () => {
  it("aceita os três modos oficiais", () => {
    assert.deepEqual([...IMAGE_PRESENTATION_MODES], [
      "auto",
      "marketplace",
      "promotional",
    ]);
    assert.equal(normalizeImagePresentation("auto"), "auto");
    assert.equal(normalizeImagePresentation("marketplace"), "marketplace");
    assert.equal(normalizeImagePresentation("promotional"), "promotional");
  });

  it("qualquer valor fora da lista vira o default (nunca erro de save)", () => {
    assert.equal(normalizeImagePresentation("AUTO"), "auto");
    assert.equal(normalizeImagePresentation("zoom:9"), "auto");
    assert.equal(normalizeImagePresentation(null), "auto");
    assert.equal(normalizeImagePresentation(undefined), "auto");
    assert.equal(normalizeImagePresentation(42), "auto");
    assert.equal(DEFAULT_IMAGE_PRESENTATION, "auto");
  });

  it("encaixe base: cover só no modo marketplace", () => {
    assert.equal(imageFitClass("marketplace"), "object-cover");
    assert.equal(imageFitClass("auto"), "object-contain");
    assert.equal(imageFitClass("promotional"), "object-contain");
  });
});

describe("image-presentation — analyzeContentBounds", () => {
  it("acha o bbox do produto numa foto de fundo branco", () => {
    const data = fixture(
      64,
      64,
      [255, 255, 255, 255],
      { x: 20, y: 24, width: 24, height: 16, rgba: [30, 30, 30, 255] },
    );
    const bounds = analyzeContentBounds(data, 64, 64);
    assert.ok(bounds);
    assert.deepEqual(bounds, { x: 20, y: 24, width: 24, height: 16 });
  });

  it("fundo branco sem produto → null (sem conclusão)", () => {
    assert.equal(analyzeContentBounds(fixture(32, 32, [255, 255, 255, 255], null), 32, 32), null);
  });

  it("borda NÃO uniforme (cena/lifestyle) → null (zoom errado pior que nenhum)", () => {
    const data = fixture(32, 32, [255, 255, 255, 255], null);
    // Pinta um xadrez na borda inteira (variedade > tolerância).
    for (let x = 0; x < 32; x++) {
      for (const y of [0, 31]) {
        const i = (y * 32 + x) * 4;
        const v = x % 2 === 0 ? 10 : 245;
        data[i] = v;
        data[i + 1] = 128;
        data[i + 2] = v;
      }
    }
    assert.equal(analyzeContentBounds(data, 32, 32), null);
  });

  it("PNG transparente: alfa < 128 conta como fundo", () => {
    const data = fixture(
      32,
      32,
      [0, 0, 0, 0],
      { x: 8, y: 8, width: 16, height: 16, rgba: [200, 40, 40, 255] },
    );
    const bounds = analyzeContentBounds(data, 32, 32);
    assert.ok(bounds);
    assert.deepEqual(bounds, { x: 8, y: 8, width: 16, height: 16 });
  });

  it("dimensão/lixo → null (nunca lança)", () => {
    assert.equal(analyzeContentBounds(new Uint8ClampedArray(0), 0, 0), null);
    assert.equal(analyzeContentBounds(new Uint8ClampedArray(16), 2, 2), null);
  });
});

describe("image-presentation — computeSmartFit", () => {
  const square = { naturalWidth: 1000, naturalHeight: 1000, boxWidth: 300, boxHeight: 300 };

  it("produto ocupando 45% da fonte → zoom ~2.2× (apara margem, não corta)", () => {
    const fit = computeSmartFit({
      ...square,
      content: { x: 275, y: 275, width: 450, height: 450 },
      mode: "auto",
    });
    assert.ok(fit);
    // 300 / (450 * 0.3) = 2.222…
    assert.ok(Math.abs(fit.scale - 300 / 135) < 1e-6);
    assert.ok(Math.abs(fit.translateX) < 1);
    assert.ok(Math.abs(fit.translateY) < 1);
  });

  it("produto minúsculo → respeita o teto MAX_ZOOM", () => {
    const fit = computeSmartFit({
      ...square,
      content: { x: 450, y: 450, width: 100, height: 100 },
      mode: "auto",
    });
    assert.ok(fit);
    assert.equal(fit.scale, MAX_ZOOM);
  });

  it("conteúdo já preenche a moldura (cover) → null (nenhum efeito)", () => {
    const fit = computeSmartFit({
      ...square,
      content: { x: 0, y: 0, width: 1000, height: 1000 },
      mode: "marketplace",
    });
    assert.equal(fit, null);
  });

  it("promotional → sempre null (composição intacta, sem análise)", () => {
    assert.equal(
      computeSmartFit({
        ...square,
        content: { x: 400, y: 400, width: 50, height: 50 },
        mode: "promotional",
      }),
      null,
    );
  });

  it("sem conteúdo analisado → null (apresentação base)", () => {
    assert.equal(computeSmartFit({ ...square, content: null, mode: "auto" }), null);
  });

  it("foto landscape inteira em moldura quadrada → sem zoom (letterbox honesto)", () => {
    const fit = computeSmartFit({
      naturalWidth: 1600,
      naturalHeight: 900,
      boxWidth: 300,
      boxHeight: 300,
      content: { x: 0, y: 0, width: 1600, height: 900 },
      mode: "auto",
    });
    assert.equal(fit, null);
  });

  it("produto fora do centro → translate centraliza o produto", () => {
    const fit = computeSmartFit({
      ...square,
      content: { x: 100, y: 400, width: 300, height: 200 },
      mode: "auto",
    });
    assert.ok(fit);
    assert.equal(fit.scale, MAX_ZOOM); // fit bruto 3.33 → cap
    assert.ok(fit.translateX > 0); // produto à esquerda → empurra p/ centro
    assert.ok(Math.abs(fit.translateY) < 1); // vertical já centrado
  });

  it("NUNCA desloca foto sem zoom (escala 1 → translação zero)", () => {
    // Faixa de conteúdo de largura total, fora do centro (caso picsum:
    // conteúdo full-width deslocado gerava Δ=-122 com z=1 → faixa vazia).
    const fit = computeSmartFit({
      ...square,
      content: { x: 0, y: 700, width: 1000, height: 200 },
      mode: "auto",
    });
    assert.equal(fit, null);
  });

  it("clamp de cobertura: borda do conteúdo não abre brecha na moldura", () => {
    const fit = computeSmartFit({
      ...square,
      content: { x: 0, y: 300, width: 300, height: 400 }, // encostado à esquerda
      mode: "auto",
    });
    assert.ok(fit);
    assert.ok(fit.translateX > 0); // move na direção do centro…
    // …mas limitado à cobertura: imagem escalada cobre [0,W] nos dois lados.
    const left = fit.originX * (1 - fit.scale) + fit.translateX;
    const right =
      fit.originX +
      fit.scale * (square.boxWidth - fit.originX) +
      fit.translateX;
    assert.ok(left <= 0.001, `borda esquerda descoberta: ${left}`);
    assert.ok(
      right >= square.boxWidth - 0.001,
      `borda direita descoberta: ${right}`,
    );
  });

  it("cover corta o produto pela metade → só conta a parte visível", () => {
    const fit = computeSmartFit({
      naturalWidth: 1000,
      naturalHeight: 1400, // retrato em moldura quadrada: cover corta y
      boxWidth: 300,
      boxHeight: 300,
      content: { x: 100, y: 0, width: 800, height: 1400 },
      mode: "marketplace",
    });
    // k = 300/1000; vista = 1000×1000 centrada (y 200..1200); conteúdo
    // visível = 800×1000 → 240×300 na moldura → já toca a altura → null.
    assert.equal(fit, null);
  });

  it("caixa sem dimensão → null (nunca lança)", () => {
    assert.equal(
      computeSmartFit({
        naturalWidth: 100,
        naturalHeight: 100,
        boxWidth: 0,
        boxHeight: 0,
        content: { x: 0, y: 0, width: 10, height: 10 },
        mode: "auto",
      }),
      null,
    );
  });
});

describe("image-presentation — smartFitStyle", () => {
  it("serializa transform + origin no formato CSS", () => {
    const style = smartFitStyle({
      scale: 2,
      translateX: 10.5,
      translateY: -4,
      originX: 150,
      originY: 120,
    });
    assert.ok(style);
    assert.equal(style.transform, "translate(10.50px, -4.00px) scale(2.0000)");
    assert.equal(style.transformOrigin, "150.00px 120.00px");
  });

  it("null → null (sem transform no DOM)", () => {
    assert.equal(smartFitStyle(null), null);
  });
});
