/**
 * Skeleton do segmento `/stores/*` — shell estático enquanto as queries
 * do marketplace resolvem (rotas `instant = false`, dados por
 * requisição). Server component leve, sem texto i18n (placeholder
 * visual puro, `aria-hidden` — o conteúdo real assume em seguida).
 */
export default function MarketplaceLoading() {
  return (
    <div
      aria-hidden="true"
      className="mx-auto w-full max-w-6xl animate-pulse px-4 py-8 sm:px-6 lg:px-8"
    >
      <div className="h-40 rounded-2xl bg-brand-background sm:h-48" />
      <div className="mt-6 flex gap-2 overflow-hidden">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={index}
            className="h-8 w-24 shrink-0 rounded-full bg-brand-background"
          />
        ))}
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <div key={index} className="space-y-2">
            {/* Espelha a moldura do card real (quadrada — ProductImageFrame)
                para não deslocar o layout quando o conteúdo assume. */}
            <div className="aspect-square rounded-xl bg-brand-background" />
            <div className="h-3 w-3/4 rounded bg-brand-background" />
            <div className="h-3 w-1/2 rounded bg-brand-background" />
          </div>
        ))}
      </div>
    </div>
  );
}
