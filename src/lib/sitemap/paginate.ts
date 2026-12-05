/**
 * Paginação explícita para as consultas do sitemap.
 *
 * Por que não uma query só: o PostgREST pode limitar silenciosamente o
 * número de linhas de uma resposta (Supabase "Max rows" / db-max-rows, por
 * omissão 1000). Sem paginação, um sitemap com mais linhas que o limite
 * sairia TRUNCADO sem nenhum erro — URLs sumiriam do Search Console. Aqui
 * cada página pede um intervalo explícito (`.range(from, to)`) e o laço só
 * para quando uma página vem VAZIA (ou no teto documentado), avançando o
 * offset pelo número de linhas RECEBIDAS: um clamp menor que a página
 * pedida apenas gera mais voltas — nunca perde e nunca repete linhas.
 *
 * Ordem estável por `id` (uuid PK) é OBRIGATÓRIA em quem chama: OFFSET sem
 * ORDER BY determinístico pode repetir/pular linhas entre páginas.
 *
 * Sem `count: "exact"` de propósito: a parada é por página vazia (uma
 * requisição extra por seção em troca de nenhum acoplamento ao header de
 * contagem — e funciona igual com qualquer clamp do servidor).
 */

/** Linhas por requisição — abaixo de qualquer clamp conhecido do PostgREST. */
export const SITEMAP_PAGE_SIZE = 1000;

/**
 * Teto de segurança por seção (loop infinito / servidor ignorando OFFSET).
 * 50k é o limite do protocolo de sitemap por ARQUIVO: ao chegar perto
 * disso o sitemap precisa virar um índice (split) — follow-up documentado,
 * não truncamento silencioso (por isso o `console.warn`).
 */
export const SITEMAP_MAX_ROWS_PER_SECTION = 50_000;

/** Página no formato do supabase-js — o laço só precisa disto. */
export type SitemapPage<T> = {
  data: T[] | null;
  error: { message: string } | null;
};

export type SitemapPageReader<T> = (
  from: number,
  to: number,
) => PromiseLike<SitemapPage<T>>;

/**
 * Lê TODAS as linhas de uma seção do sitemap, página a página.
 *
 * - Erro em QUALQUER página → lança (o chamador decide: seção inteira
 *   descartada ou a rota cai no fallback — all-or-nothing, nunca um
 *   sitemap pela metade);
 * - `options.pageSize`/`options.maxRows` existem para os testes
 *   unitários simularem clamp e teto; produção usa os defaults.
 */
export async function fetchAllPages<T>(
  readPage: SitemapPageReader<T>,
  options: { pageSize?: number; maxRows?: number } = {},
): Promise<T[]> {
  const pageSize = options.pageSize ?? SITEMAP_PAGE_SIZE;
  const maxRows = options.maxRows ?? SITEMAP_MAX_ROWS_PER_SECTION;
  const rows: T[] = [];
  let from = 0;
  for (;;) {
    const page = await readPage(from, from + pageSize - 1);
    if (page.error !== null) throw new Error(page.error.message);
    const batch = page.data ?? [];
    if (batch.length === 0) break; // página vazia = fim da seção
    rows.push(...batch);
    from += batch.length; // avança pelo recebido (robusto a clamp)
    if (rows.length >= maxRows) {
      console.warn(
        `[sitemap] teto de ${maxRows} linhas atingido em uma seção — ` +
          "divida o sitemap em índice antes de ultrapassar o limite de " +
          "50k URLs por arquivo",
      );
      break;
    }
  }
  return rows;
}
