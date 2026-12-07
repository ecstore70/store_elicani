import type { ReactNode } from "react";
import type { ImagePresentation } from "@/lib/catalog/image-presentation";
import { SmartFitImage } from "./smart-fit-image";

/**
 * Moldura de apresentação de imagem de produto — o ÚNICO ponto onde a
 * imagem do produto é emoldurada (marketplace, vitrine, busca,
 * categorias, destaque/novos, relacionados, preview do editor).
 *
 * • superfície near-white (`bg-brand-background` #f8fafc por default):
 *   limpa, neutra, quase branca — o produto salta sem virar "caixa
 *   cinza" nem carregar branding nova;
 * • proporção/cantos são da SUPERFÍCIE (`className` da moldura) — o
 *   encaixe + zoom vêm SEMPRE do `SmartFitImage` (nenuma página
 *   reimplementa lógica de imagem);
 * • `fallback` honesto quando não há foto (ícone + alt i18n do chamador);
 * • `children` = badges sobre a imagem (desconto, esgotado…);
 * • `zoomOnHover` = micro-zoom do card (o hover escala um WRAPPER, o
 *   transform do encaixe mora na `<img>` — nunca se sobrescrevem).
 */
export function ProductImageFrame({
  src,
  alt,
  mode,
  className = "aspect-square",
  surfaceClassName = "bg-brand-background",
  fallback,
  zoomOnHover = false,
  children,
}: {
  src: string | null;
  alt: string;
  mode: ImagePresentation;
  /** Proporção/cantos da moldura (default quadrado — grade densa). */
  className?: string;
  /** Superfície atrás da imagem (token de design do chamador). */
  surfaceClassName?: string;
  /** Renderizado quando `src` é null. */
  fallback?: ReactNode;
  /** Micro-zoom no hover do card (wrapper separado do transform). */
  zoomOnHover?: boolean;
  /** Badges/overlays sobre a imagem. */
  children?: ReactNode;
}) {
  return (
    <div
      className={`relative overflow-hidden ${surfaceClassName} ${className}`}
    >
      {src ? (
        zoomOnHover ? (
          <div className="h-full w-full transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transition-none">
            <SmartFitImage src={src} alt={alt} mode={mode} />
          </div>
        ) : (
          <SmartFitImage src={src} alt={alt} mode={mode} />
        )
      ) : (
        fallback
      )}
      {children}
    </div>
  );
}
