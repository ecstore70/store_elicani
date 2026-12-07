/**
 * Sistema de APRESENTAÇÃO de imagem de produto — lógica PURA, única fonte
 * de verdade para marketplace, vitrine, busca, categorias, destaque/novos,
 * relacionados e preview do editor. Nenhuma página reimplementa encaixe.
 *
 * Princípios (o original NUNCA é alterado — só o como exibir):
 *  • moldura consistente + superfície near-white → o produto não flutua
 *    num mar de branco idêntico ao da foto;
 *  • `analyzeContentBounds` mede onde o PRODUTO está na fonte (bbox do
 *    conteúdo não-fundo, amostrado na borda) — imagem com 45% de produto
 *    e 55% de margem é reconhecida como tal;
 *  • `computeSmartFit` dá o maior zoom que deixa o CONTEÚDO inteiro
 *    dentro da moldura (apara margem de fundo, NUNCA corta produto,
 *    cap `MAX_ZOOM`) e centraliza o produto — automático, zero config;
 *  • modo `promotional` pula a análise (folhetos preservam composição).
 *
 * Modos:
 *  • `auto` (default)      — `contain` + aparar margem + centralizar;
 *  • `marketplace`         — `cover` (moldura totalmente preenchida, ar
 *                            comercial) + aparar margem ainda visível;
 *  • `promotional`         — `contain` puro, sem análise nem zoom.
 *
 * Análise fail-safe: borda NÃO uniforme (foto de lifestyle), PNG
 * transparente sem fundo único, canvas bloqueado por CORS, caixa sem
 * dimensão → `null` = apresentação base, nunca quebra a imagem.
 */

export const IMAGE_PRESENTATION_MODES = [
  "auto",
  "marketplace",
  "promotional",
] as const;

export type ImagePresentation = (typeof IMAGE_PRESENTATION_MODES)[number];

/** Default do banco e da UI — cobre produtos existentes sem migração. */
export const DEFAULT_IMAGE_PRESENTATION: ImagePresentation = "auto";

/** Whitelist do servidor: qualquer lixo vira `auto` (nunca erro de save). */
export function normalizeImagePresentation(
  value: unknown,
): ImagePresentation {
  return (IMAGE_PRESENTATION_MODES as readonly unknown[]).includes(value)
    ? (value as ImagePresentation)
    : DEFAULT_IMAGE_PRESENTATION;
}

/** Classes de encaixe base por modo (Tailwind estático, gerável). */
export function imageFitClass(mode: ImagePresentation): string {
  return mode === "marketplace" ? "object-cover" : "object-contain";
}

/** Teto do zoom automático — cortar produto é pior que ver margem. */
export const MAX_ZOOM = 2.4;

export type ContentBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/**
 * BBox do conteúdo (produto/arte) em RGBA downscaled.
 *
 * Fundo estimado pela MEDIANA da borda; só conclui havendo borda
 * uniforme (≥ `UNIFORM_MIN` das amostras dentro de `tolerance`). Borda
 * variada (cena real) → `null`: sem zoom é mais seguro que zoom errado.
 * Pixels com alfa < 128 contam como fundo (PNG transparente).
 */
export function analyzeContentBounds(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance = 30,
  uniformMin = 0.7,
): ContentBounds | null {
  const pixelCount = width * height;
  if (width < 4 || height < 4 || rgba.length < pixelCount * 4) return null;

  const at = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return [rgba[i], rgba[i + 1], rgba[i + 2], rgba[i + 3]] as const;
  };

  // Amostras da borda (passo limita o custo em imagens grandes).
  const step = Math.max(1, Math.floor(Math.min(width, height) / 48));
  const border: number[][] = [];
  for (let x = 0; x < width; x += step) {
    border.push([...at(x, 0)]);
    border.push([...at(x, height - 1)]);
  }
  for (let y = 0; y < height; y += step) {
    border.push([...at(0, y)]);
    border.push([...at(width - 1, y)]);
  }
  if (border.length < 16) return null;

  const opaque = border.filter((p) => p[3] >= 128);
  const transparent = border.length - opaque.length;

  // Caso A — PNG recortado (borda majoritariamente transparente): o
  // conteúdo é simplesmente o que é opaco.
  const transparentBackground = transparent / border.length >= 0.7;

  let bg: number[] | null = null;
  if (!transparentBackground) {
    // Caso B — borda opaca: fundo = mediana; só conclui com borda
    // uniforme (cena/gradiente → sem zoom é mais seguro que zoom errado).
    if (opaque.length < 16) return null;
    const median = (channel: 0 | 1 | 2) => {
      const values = opaque.map((p) => p[channel]).sort((a, b) => a - b);
      return values[Math.floor(values.length / 2)];
    };
    bg = [median(0), median(1), median(2)];
    const distance = (p: number[]) =>
      Math.max(
        Math.abs(p[0] - bg![0]),
        Math.abs(p[1] - bg![1]),
        Math.abs(p[2] - bg![2]),
      );
    const uniform =
      opaque.filter((p) => distance(p) <= tolerance).length / opaque.length;
    if (uniform < uniformMin) return null;
  }

  const distance = (p: number[]) =>
    bg === null
      ? Infinity
      : Math.max(
          Math.abs(p[0] - bg[0]),
          Math.abs(p[1] - bg[1]),
          Math.abs(p[2] - bg[2]),
        );

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let count = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = at(x, y);
      if (p[3] < 128) continue; // transparente = fundo
      if (distance([...p]) <= tolerance) continue;
      count++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  // Quase nada de conteúdo = arte vazia/ruído → sem conclusão.
  if (count < pixelCount * 0.004 || maxX < 0) return null;

  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

export type SmartFitInput = {
  naturalWidth: number;
  naturalHeight: number;
  boxWidth: number;
  boxHeight: number;
  /** Bbox do conteúdo em pixels da FONTE (`null` = sem análise). */
  content: ContentBounds | null;
  mode: ImagePresentation;
};

export type SmartFit = {
  /** ≥ 1 — só amplia (apara fundo), nunca encolhe. */
  scale: number;
  translateX: number;
  translateY: number;
  originX: number;
  originY: number;
};

/**
 * Encaixe inteligente → transform CSS (`translate(...) scale(...)` com
 * `transform-origin` no centro do conteúdo).
 *
 * Geometria: a moldura vê a fonte com escala `k` (contain = min,
 * cover = max, ambas centralizadas). O conteúdo VISÍVEL (bbox ∩ vista)
 * recebe o maior `scale` que ainda cabe inteiro (≤ `MAX_ZOOM`); o
 * `translate` centraliza o conteúdo, CLAMPADO ao intervalo que mantém a
 * imagem cobrindo a moldura (nunca faixa vazia; escala 1 ⇒ sem
 * translação). Efeito perceptível nenhum → `null` (DOM limpo).
 */
export function computeSmartFit(input: SmartFitInput): SmartFit | null {
  const { naturalWidth, naturalHeight, boxWidth, boxHeight, content, mode } =
    input;
  if (mode === "promotional") return null;
  if (!content) return null;
  if (
    naturalWidth <= 0 ||
    naturalHeight <= 0 ||
    boxWidth <= 0 ||
    boxHeight <= 0
  ) {
    return null;
  }

  const cover = mode === "marketplace";
  const k = cover
    ? Math.max(boxWidth / naturalWidth, boxHeight / naturalHeight)
    : Math.min(boxWidth / naturalWidth, boxHeight / naturalHeight);

  // Retângulo da fonte visível na moldura (cover corta as bordas).
  const viewWidth = boxWidth / k;
  const viewHeight = boxHeight / k;
  const viewX = (naturalWidth - viewWidth) / 2;
  const viewY = (naturalHeight - viewHeight) / 2;

  // Conteúdo visível = interseção bbox ∩ vista.
  const x = Math.max(content.x, viewX);
  const y = Math.max(content.y, viewY);
  const x2 = Math.min(content.x + content.width, viewX + viewWidth);
  const y2 = Math.min(content.y + content.height, viewY + viewHeight);
  const width = x2 - x;
  const height = y2 - y;
  if (width <= 0 || height <= 0) return null;

  const fit = Math.min(boxWidth / (width * k), boxHeight / (height * k));
  const scale = Math.min(Math.max(fit, 1), MAX_ZOOM);

  const originX = (x + width / 2 - viewX) * k;
  const originY = (y + height / 2 - viewY) * k;

  /**
   * Translate desejado = centralizar o conteúdo no centro da moldura,
   * LIMITADO ao intervalo que mantém a imagem COBRINDO a moldura
   * (`p' = o + s(p−o) + t` com p∈[0,W] cobrindo [0,W] exige
   * `t ∈ [−(W−o)(s−1), o(s−1)]`). Garantias do clamp:
   *   • escala 1 ⇒ intervalo {0} → NUNCA desloca foto sem zoom (antes
   *     uma foto full-bleed com conteúdo fora do centro era puxada,
   *     deixando faixa de superfície vazia);
   *   • conteúdo encostado na borda ⇒ o máximo de centralização que não
   *     abre brecha (produto rende mais que superfície vazia).
   */
  const clampTranslate = (origin: number, box: number) => {
    const min = (box - origin) * (1 - scale);
    const max = origin * (scale - 1);
    return Math.min(Math.max(box / 2 - origin, min), max);
  };
  const translateX = clampTranslate(originX, boxWidth);
  const translateY = clampTranslate(originY, boxHeight);

  // Nenhum efeito perceptível (zoom ≤2% e translação <1px) → null (DOM
  // limpo; no caso escala 1 o clamp já zera a translação e o zoom puro
  // centrado continua renderizando — ele é o caso 45%).
  if (
    scale <= 1.02 &&
    Math.abs(translateX) < 1 &&
    Math.abs(translateY) < 1
  ) {
    return null;
  }

  return { scale, translateX, translateY, originX, originY };
}

/** Serializa o fit para as props CSS da imagem. */
export function smartFitStyle(fit: SmartFit | null): {
  transform: string;
  transformOrigin: string;
} | null {
  if (!fit) return null;
  return {
    transform: `translate(${fit.translateX.toFixed(2)}px, ${fit.translateY.toFixed(2)}px) scale(${fit.scale.toFixed(4)})`,
    transformOrigin: `${fit.originX.toFixed(2)}px ${fit.originY.toFixed(2)}px`,
  };
}
