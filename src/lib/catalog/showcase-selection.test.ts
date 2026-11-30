import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { ORDER_STATUSES } from "../orders/search.ts";
import { isValidSale } from "../reports/aggregate.ts";

/**
 * Contrato da seleção priorizada do diretório público `/stores` — lê as
 * fontes (o runner não parseia SQL nem JSX) para garantir:
 *
 *  • PRIORIDADES na ordem certa: vendas reais (RPC agregado) → destaque
 *    do comerciante → fallback com produtos existentes; nunca inverte,
 *    nunca inventa produto;
 *  • a regra de venda VÁLIDA no SQL é a MESMA `isValidSale` de
 *    `reports/aggregate.ts` (whitelist travada por paridade — um lado
 *    sem o outro reprova o teste);
 *  • o RPC é SECURITY DEFINER com search_path fixo, filtra loja ATIVA e
 *    produto DISPONÍVEL dentro do corpo e NUNCA devolve PII;
 *  • a interface não alega "mais vendidos" (a origem é interna).
 */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(HERE, "../../..");

const read = (relative: string) =>
  readFileSync(path.join(PROJECT, relative), "utf8");

const QUERIES = "src/lib/catalog/queries.ts";
const PAGE = "src/app/(marketing)/stores/page.tsx";
const RAIL = "src/components/marketing/product-rail.tsx";

function migrationSource(): string {
  const dir = path.join(PROJECT, "supabase/migrations");
  const matches = readdirSync(dir).filter((file) =>
    file.includes("showcase_products_by_sales"),
  );
  assert.equal(
    matches.length,
    1,
    `esperada UMA migração do RPC, encontradas: ${matches.join(", ")}`,
  );
  return readFileSync(path.join(dir, matches[0]), "utf8");
}

/** Corpo SQL entre os delimitadores `$$` (comentários incluídos). */
function sqlBody(source: string): string {
  const start = source.indexOf("as $$");
  const end = source.indexOf("$$;", start);
  assert.ok(start >= 0 && end > start, "função delimitada por $$");
  return source.slice(start, end);
}

describe("migração showcase_products_by_sales (RPC do ranking)", () => {
  const source = migrationSource();
  const body = sqlBody(source);

  it("SECURITY DEFINER com search_path fixo (mesmo padrão do B1)", () => {
    assert.match(source, /security definer/);
    assert.match(source, /set search_path = ''/);
  });

  it("paridade EXATA com isValidSale: o SQL conta o mesmo que a app", () => {
    const match = body.match(/o\.status in \(([^)]*)\)/);
    assert.ok(match, "whitelist de status presente no corpo");
    const sqlStatuses = [...match[1].matchAll(/'([^']+)'/g)].map((entry) => {
      return entry[1];
    });
    assert.ok(sqlStatuses.length > 0, "whitelist não vazia");
    // Cada estado do banco conta no SQL iff a app o considera venda válida.
    for (const status of ORDER_STATUSES) {
      assert.equal(
        sqlStatuses.includes(status),
        isValidSale(status),
        `paridade de status quebrada para "${status}"`,
      );
    }
    assert.ok(!isValidSale("cancelled"), "cancelada nunca conta (baseline)");
  });

  it("definer filtra loja ATIVA e produto DISPONÍVEL no corpo", () => {
    assert.ok(body.includes("s.is_active = true"), "filtro de ativas");
    assert.ok(body.includes("p.is_available = true"), "só disponíveis");
    assert.ok(body.includes("oi.product_id is not null"), "só itens com produto");
  });

  it("NUNCA PII: corpo sem dados de cliente/encomenda", () => {
    assert.ok(!body.includes("customer"), "sem campos de cliente");
    assert.ok(!body.includes("o.total"), "sem totais da encomenda");
    assert.ok(!body.includes("o.reference"), "sem referência da encomenda");
    assert.ok(!body.includes("unit_price"), "sem preços de venda por item");
  });

  it("ranqueio determinístico POR LOJA (unidades → destaque → data → id)", () => {
    assert.ok(body.includes("row_number() over"), "posição por janela");
    assert.ok(body.includes("partition by c.store_id"), "partição = loja");
    assert.ok(body.includes("c.units desc"), "unidades primeiro");
    assert.ok(body.includes("c.is_featured desc"), "desempate no destaque");
    assert.ok(body.includes("c.created_at desc"), "desempate na data");
    assert.ok(body.includes("r.store_units > 0"), "gate: sem venda, sem retorno");
  });

  it("grants mínimos: público não herda; anon + authenticated executam", () => {
    assert.match(
      source,
      /revoke execute on function public\.showcase_products_by_sales\(uuid\[\], integer\) from public;/,
    );
    assert.match(
      source,
      /grant execute on function public\.showcase_products_by_sales\(uuid\[\], integer\) to anon;/,
    );
    assert.match(
      source,
      /grant execute on function public\.showcase_products_by_sales\(uuid\[\], integer\) to authenticated;/,
    );
  });
});

describe("seleção priorizada (listShowcaseSelectionByStore)", () => {
  const src = read(QUERIES);

  it("três prioridades, na ordem: vendas (RPC) → destaque → fallback", () => {
    const start = src.indexOf("export async function listShowcaseSelectionByStore");
    assert.ok(start >= 0, "função deve existir em catalog/queries.ts");
    const end = src.indexOf("\nexport ", start + 10);
    const fn = src.slice(start, end > 0 ? end : src.length);

    const rpcAt = fn.indexOf('"showcase_products_by_sales"');
    const salesAt = fn.indexOf('source: "sales"');
    const featuredAt = fn.indexOf('collectProducts(selections, results, "featured")');
    const fallbackAt = fn.indexOf('collectProducts(selections, results, "fallback")');
    assert.ok(rpcAt >= 0, "chama o RPC de vendas");
    assert.ok(
      rpcAt < salesAt && salesAt < featuredAt && featuredAt < fallbackAt,
      `ordem errada (rpc=${rpcAt}, sales=${salesAt}, featured=${featuredAt}, fallback=${fallbackAt})`,
    );

    // Destaque continua a marcar `is_featured`; fallback continua a ser a
    // ordem do próprio comerciante (sort_order → created_at asc).
    assert.ok(fn.includes('.eq("is_featured", true)'), "fase do destaque");
    assert.ok(
      fn.includes('.order("created_at", { ascending: true })'),
      "fallback na ordem do comerciante",
    );
    assert.ok(
      fn.includes("SHOWCASE_PRODUCTS_PER_STORE"),
      "teto por loja aplicado",
    );
  });

  it("parser fail-closed: payload fora do contrato vira seleção vazia", () => {
    const start = src.indexOf("function parseSalesSelection");
    assert.ok(start >= 0, "parser do RPC existe");
    const end = src.indexOf("\nexport ", start);
    const fn = src.slice(start, end > 0 ? end : src.length);
    assert.ok(fn.includes("Array.isArray(raw)"), "guarda de array");
    assert.ok(fn.includes("if (!valid) continue;"), "linha inválida descartada");
    assert.ok(fn.includes("row.is_available === true"), "só disponível aceite");
  });

  it("sem dados fixos: nenhum uuid/loja/produto hardcoded", () => {
    assert.ok(
      !/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(src),
      "nenhum uuid literal",
    );
  });
});

describe("interface: rótulo simples, sem alegação de mais vendidos", () => {
  const page = read(PAGE);
  const rail = read(RAIL);
  const both = `${page}\n${rail}`;

  it("vendas e destaque partilham 'Em destaque'; fallback é genérico", () => {
    assert.ok(page.includes('selection?.source === "sales"'), "origem vendas");
    assert.ok(
      page.includes('selection?.source === "featured"'),
      "origem destaque",
    );
    assert.ok(page.includes('t("stores.featured")'), "rótulo em destaque");
    assert.ok(page.includes('t("stores.products")'), "rótulo genérico");
  });

  it("nenhuma UI alega 'mais vendidos'/best-seller (origem é interna)", () => {
    assert.ok(
      !/mais vendidos|best[\s-]?sell/i.test(both),
      "sem alegação de ranking na interface",
    );
  });
});
