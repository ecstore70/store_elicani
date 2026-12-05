import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  fetchAllPages,
  SITEMAP_MAX_ROWS_PER_SECTION,
  SITEMAP_PAGE_SIZE,
} from "./paginate.ts";

/**
 * Contrato da paginação do sitemap: nenhuma linha pode ser perdida ou
 * repetida entre páginas — nem quando o servidor limita (clamp) a
 * resposta, nem quando uma página vem vazia, nem quando uma consulta
 * falha no meio.
 */

type Row = { id: number };

/** Mock com `total` linhas; `clamp` simula o limite de linhas do PostgREST. */
function reader(total: number, options: { clamp?: number } = {}) {
  const rows: Row[] = Array.from({ length: total }, (_, i) => ({ id: i }));
  const calls: Array<[number, number]> = [];
  const readPage = (from: number, to: number): Promise<{ data: Row[] | null; error: { message: string } | null }> => {
    calls.push([from, to]);
    const end = options.clamp ? Math.min(to, from + options.clamp - 1) : to;
    return Promise.resolve({ data: rows.slice(from, end + 1), error: null });
  };
  return { calls, readPage };
}

const ids = (rows: Row[]) => rows.map((row) => row.id);

describe("fetchAllPages (paginação explícita do sitemap)", () => {
  it("lê tudo: páginas cheias até a página vazia, com offsets corretos", async () => {
    const { calls, readPage } = reader(2500);
    const rows = await fetchAllPages(readPage, { pageSize: 1000 });
    assert.equal(rows.length, 2500);
    assert.deepEqual(ids(rows), Array.from({ length: 2500 }, (_, i) => i));
    assert.deepEqual(
      calls,
      [
        [0, 999],
        [1000, 1999],
        [2000, 2999], // devolve 500 (fim dos dados)
        [2500, 3499], // avança pelo RECEBIDO → vazia → para
      ],
      "offset avança pelo recebido e a página vazia encerra",
    );
  });

  it("clamp do servidor (página menor que o pedido) não perde nem repete linha", async () => {
    // Servidor responde no máximo 400 linhas por página mesmo pedindo 1000:
    // o laço avança 400 em 400 até esgotar as 950 — nada some, nada repete.
    const { readPage } = reader(950, { clamp: 400 });
    const rows = await fetchAllPages(readPage, { pageSize: 1000 });
    assert.equal(rows.length, 950);
    assert.deepEqual(ids(rows), Array.from({ length: 950 }, (_, i) => i));
  });

  it("primeira página vazia → seção vazia, sem laço infinito", async () => {
    const rows = await fetchAllPages(
      () => Promise.resolve({ data: [], error: null }),
      { pageSize: 10 },
    );
    assert.deepEqual(rows, []);
  });

  it("erro em qualquer página → lança (seção inteira descartada)", async () => {
    let page = 0;
    await assert.rejects(
      fetchAllPages(
        () => {
          page += 1;
          return Promise.resolve(
            page === 1
              ? { data: [{ id: 1 }], error: null }
              : { data: null, error: { message: "boom" } },
          );
        },
        { pageSize: 1 },
      ),
      /boom/,
      "falha no meio da leitura propaga (all-or-nothing)",
    );
    await assert.rejects(
      fetchAllPages(
        () => Promise.resolve({ data: null, error: { message: "logo de cara" } }),
        { pageSize: 1 },
      ),
      /logo de cara/,
    );
  });

  it("teto documentado interrompe a leitura, com aviso — e os limites de produção", async () => {
    const originalWarn = console.warn;
    const warnings: string[] = [];
    console.warn = (message: string) => {
      warnings.push(message);
    };
    try {
      const rows = await fetchAllPages(
        (from, to) =>
          Promise.resolve({
            data: Array.from({ length: to - from + 1 }, (_, i) => ({ id: from + i })),
            error: null,
          }),
        { pageSize: 10, maxRows: 25 },
      );
      assert.equal(
        rows.length,
        30,
        "para ao chegar no teto (no máximo uma página além — nunca truncate no meio)",
      );
    } finally {
      console.warn = originalWarn;
    }
    assert.equal(warnings.length, 1, "avisa o operador (não truncamento mudo)");
    assert.match(warnings[0], /teto de 25/);
    assert.equal(SITEMAP_PAGE_SIZE, 1000);
    assert.equal(SITEMAP_MAX_ROWS_PER_SECTION, 50_000);
  });
});
