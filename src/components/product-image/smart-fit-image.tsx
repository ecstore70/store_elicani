"use client";

import { useEffect, useRef, useState } from "react";
import {
  analyzeContentBounds,
  computeSmartFit,
  imageFitClass,
  smartFitStyle,
  type ContentBounds,
  type ImagePresentation,
  type SmartFit,
} from "@/lib/catalog/image-presentation";

/**
 * Imagem de produto com encaixe inteligente (cliente).
 *
 * No `load` (lazy = perto do viewport) faz UMA análise barata (canvas
 * ≤ 128 px) medindo onde o conteúdo está na fonte e aplica o transform
 * de `computeSmartFit` (apara margem de fundo, nunca corta produto).
 * `promotional` pula a análise; resultado é cacheado (resize só reencaixa).
 *
 * CORS: a análise exige `crossOrigin="anonymous"` (bucket da plataforma
 * envia `access-control-allow-origin: *`). URL externa sem CORS → o
 * `onError` remonta a imagem SEM crossOrigin (apresentação base, sem
 * zoom) — a imagem nunca fica quebrada por causa da inteligência.
 */
export function SmartFitImage({
  src,
  alt,
  mode,
}: {
  src: string;
  alt: string;
  mode: ImagePresentation;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const contentRef = useRef<ContentBounds | null>(null);
  const analyzedRef = useRef(false);
  const [fit, setFit] = useState<SmartFit | null>(null);
  const [plain, setPlain] = useState(false);

  useEffect(() => {
    const img = imgRef.current;
    if (!img || mode === "promotional" || plain) {
      setFit(null);
      return;
    }

    let disposed = false;

    const apply = () => {
      const el = imgRef.current;
      if (disposed || !el || !el.naturalWidth || !el.clientWidth) return;
      try {
        if (!analyzedRef.current) {
          analyzedRef.current = true;
          const naturalWidth = el.naturalWidth;
          const naturalHeight = el.naturalHeight;
          const down = Math.min(1, 128 / Math.max(naturalWidth, naturalHeight));
          const width = Math.max(4, Math.round(naturalWidth * down));
          const height = Math.max(4, Math.round(naturalHeight * down));
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(el, 0, 0, width, height);
          const bounds = analyzeContentBounds(
            ctx.getImageData(0, 0, width, height).data,
            width,
            height,
          );
          contentRef.current = bounds
            ? {
                x: bounds.x / down,
                y: bounds.y / down,
                width: bounds.width / down,
                height: bounds.height / down,
              }
            : null;
        }
        setFit(
          computeSmartFit({
            naturalWidth: el.naturalWidth,
            naturalHeight: el.naturalHeight,
            boxWidth: el.clientWidth,
            boxHeight: el.clientHeight,
            content: contentRef.current,
            mode,
          }),
        );
      } catch {
        setFit(null); // canvas bloqueado → apresentação base
      }
    };

    if (img.complete && img.naturalWidth) {
      apply();
    } else {
      img.addEventListener("load", apply, { once: true });
    }

    const observer = new ResizeObserver(() => apply());
    observer.observe(img);

    return () => {
      disposed = true;
      observer.disconnect();
      img.removeEventListener("load", apply);
    };
  }, [src, mode, plain]);

  const style = smartFitStyle(fit);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      // `key` garante remontagem limpa ao cair para o modo plain.
      key={plain ? `${src}#plain` : `${src}#cors`}
      ref={imgRef}
      src={src}
      alt={alt}
      crossOrigin={plain ? undefined : "anonymous"}
      loading="lazy"
      decoding="async"
      onError={() => setPlain(true)}
      className={`h-full w-full ${imageFitClass(mode)} transition-transform duration-300 ease-out motion-reduce:transition-none`}
      style={style ?? undefined}
    />
  );
}
