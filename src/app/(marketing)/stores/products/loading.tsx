/**
 * Skeleton da listagem `/stores/products` — rota SEM caminho de 404
 * (lista vazio responde 200), então um `loading.tsx` de segmento é
 * seguro aqui: o streaming antecipado não pode perder status algum.
 * Ver `MarketplaceSkeleton` para o caso do `/stores/categories/*`.
 */
export { MarketplaceSkeleton as default } from "@/components/marketplace/marketplace-skeleton";
