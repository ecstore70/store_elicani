/**
 * Skeleton do marketplace (`/stores*`) — placeholder visual puro enquanto
 * as queries resolvem (rotas `instant = false`, dados por requisição).
 * Server component leve, sem texto i18n (placeholder `aria-hidden` — o
 * conteúdo real assume em seguida).
 *
 * NÃO é um `loading.tsx` de segmento em `stores/`: tal boundary também
 * envolveria `/stores/categories/*`, e com o streaming já iniciado o
 * `notFound()` daquele caminho perderia o status 404 (vira 200 +
 * noindex — docs loading.md, "Status codes"). Por isso a home usa este
 * skeleton como fallback de Suspense INTERNO (árvore só dela) e as
 * rotas sem caminho de 404 (listagem/busca) o usam como `loading.tsx`
 * próprio.
 */
export function MarketplaceSkeleton() {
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
            <div className="aspect-[4/3] rounded-xl bg-brand-background" />
            <div className="h-3 w-3/4 rounded bg-brand-background" />
            <div className="h-3 w-1/2 rounded bg-brand-background" />
          </div>
        ))}
      </div>
    </div>
  );
}
