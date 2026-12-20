import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import manifest from "../../app/manifest.ts";
import { BRAND_ASSET_VERSION } from "./version.ts";
import { PLATFORM_ICONS, PLATFORM_OG_IMAGE } from "../stores/metadata.ts";

/**
 * Identidade de favicon/app-icon — a ÚNICA estratégia é a Elicani.
 *
 * O projeto já sofreu a migração completa para fora do starter
 * Next.js/Vercel: os assets de template (`public/next.svg`, `vercel.svg`,
 * `file.svg`, `globe.svg`, `window.svg` e o favicon.ico original) foram
 * removidos e substituídos pelos assets oficiais em `public/brand/`.
 *
 * Regra arquitetural desta geração (ver src/lib/stores/metadata.ts):
 *  1. file-conventions de ícone em `src/app/` (favicon.ico, icon.svg,
 *     apple-icon.png) são PROIBIDAS — o Next as anteponha no <head> às
 *     declarações do segmento filho e o favicon configurado pelo
 *     comerciante perderia sempre para o da plataforma;
 *  2. a fonte de verdade é o objeto `metadata.icons` do root layout
 *     (PLATFORM_ICONS), que as páginas de loja/produto substituem quando o
 *     comerciante tem branding próprio (e herdam quando não têm);
 *  3. `public/favicon.ico` continua a responder a pedidos diretos legados
 *     (`/favicon.ico`) com os bytes da marca — fora de `src/app/` não gera
 *     nenhuma declaração automática;
 *  4. todos os URLs de ícone da plataforma carregam `?v=BRAND_ASSET_VERSION`
 *     para nenhum browser/crawler servir bytes antigos do cache;
 *  5. o app Android (launcher + splash, gerados por
 *     scripts/generate-brand.mjs em android/.../res/) também é Elicani —
 *     o bloco "Android" abaixo trava isso.
 *
 * Roda com `npm test` (cwd = raiz do repositório).
 */
const ROOT = process.cwd();
const RES = path.join(ROOT, "android", "app", "src", "main", "res");

function bytes(relative: string): Buffer {
  return readFileSync(path.join(ROOT, relative));
}

describe("brand: favicon/app-icon", () => {
  it("public/favicon.ico é exatamente o favicon da marca Elicani", () => {
    assert.ok(existsSync(path.join(ROOT, "public/favicon.ico")));
    assert.ok(
      bytes("public/favicon.ico").equals(
        bytes("public/brand/elicani-favicon.ico"),
      ),
      "public/favicon.ico diverge de public/brand/elicani-favicon.ico",
    );
  });

  it("nenhuma file-convention de ícone em src/app/ (fonte única: metadata)", () => {
    for (const file of ["favicon.ico", "icon.svg", "apple-icon.png"]) {
      assert.ok(
        !existsSync(path.join(ROOT, "src/app", file)),
        `src/app/${file} reintroduzida — geraria declaração automática no <head> e sobreporia o favicon do comerciante`,
      );
    }
  });

  it("root layout declara os ícones da plataforma via PLATFORM_ICONS", () => {
    const layout = bytes("src/app/layout.tsx").toString("utf8");
    assert.match(layout, /icons:\s*PLATFORM_ICONS/);

    const icons = PLATFORM_ICONS as {
      icon?: Array<{ url: string }>;
      apple?: Array<{ url: string }>;
    };
    const urls = [...(icons.icon ?? []), ...(icons.apple ?? [])];
    assert.ok(urls.length >= 3, "plataforma declara ico + svg + apple");
    for (const entry of urls) {
      assert.match(entry.url, /^\/(favicon\.ico|brand\/elicani-)/);
      assert.ok(
        entry.url.includes(`?v=${BRAND_ASSET_VERSION}`),
        `ícone da plataforma sem versionamento de cache (?v=): ${entry.url}`,
      );
      const file = entry.url.replace(/^\//, "").split("?")[0];
      assert.ok(
        existsSync(path.join(ROOT, "public", file)),
        `asset em falta: ${file}`,
      );
    }
  });

  it("og:image da plataforma existe em public/brand/", () => {
    assert.equal(PLATFORM_OG_IMAGE, "/brand/elicani-og.png");
    assert.ok(existsSync(path.join(ROOT, "public", PLATFORM_OG_IMAGE.slice(1))));
  });

  it("assets de marca oficiais presentes e o SVG carrega o nome Elicani", () => {
    assert.match(
      bytes("public/brand/elicani-favicon.svg").toString("utf8"),
      /Elicani/,
    );
    for (const asset of [
      "elicani-favicon.ico",
      "elicani-apple-icon.png",
      "elicani-og.png",
      "elicani-logo.svg",
      "elicani-mark.svg",
      "elicani-icon-192.png",
      "elicani-icon-512.png",
    ]) {
      assert.ok(
        existsSync(path.join(ROOT, "public/brand", asset)),
        `public/brand/${asset} em falta`,
      );
    }
  });

  it("nenhum asset de template Next.js/Vercel no repositório", () => {
    for (const asset of [
      "next.svg",
      "vercel.svg",
      "file.svg",
      "globe.svg",
      "window.svg",
      "icon.svg",
      "apple-icon.png",
    ]) {
      assert.ok(
        !existsSync(path.join(ROOT, "public", asset)),
        `public/${asset} é asset de template ou duplicado`,
      );
      assert.ok(
        !existsSync(path.join(ROOT, "src/app", asset)),
        `src/app/${asset} proibido (file-conventions conflitam com a identidade da loja)`,
      );
    }
  });

  it("manifest usa exclusivamente ícones da marca, versionados", () => {
    const route = manifest();
    assert.equal(route.name, "Elicani");
    assert.ok(Array.isArray(route.icons) && route.icons.length > 0);
    for (const icon of route.icons) {
      assert.match(icon.src, /^\/brand\/elicani-/);
      assert.ok(
        icon.src.includes(`?v=${BRAND_ASSET_VERSION}`),
        `ícone do manifest sem versionamento de cache (?v=): ${icon.src}`,
      );
    }
    // PWA:192 +512 + maskable512 (propósitos separados, como manda o
    // spec — um só ficheiro com "any maskable" é a alternativa válida).
    const sizes = route.icons.map((i) => `${i.sizes}:${i.purpose ?? "any"}`);
    assert.ok(sizes.includes("192x192:any"), "manifest sem ícone192");
    assert.ok(sizes.includes("512x512:any"), "manifest sem ícone512");
    assert.ok(sizes.includes("512x512:maskable"), "manifest sem ícone512 maskable");
  });
});

describe("brand: Android (launcher + splash do app nativo)", () => {
  it("manifest nativo aponta para @mipmap/ic_launcher (+round)", () => {
    const mf = bytes("android/app/src/main/AndroidManifest.xml").toString("utf8");
    assert.match(mf, /android:icon="@mipmap\/ic_launcher"/);
    assert.match(mf, /android:roundIcon="@mipmap\/ic_launcher_round"/);
  });

  it("fundo da camada adaptiva = azul oficial #2563EB", () => {
    const xml = bytes(
      "android/app/src/main/res/values/ic_launcher_background.xml",
    ).toString("utf8");
    assert.match(xml, /#2563EB/);
  });

  it("launcher completo em todas as densidades (legacy + adaptivo)", () => {
    for (const d of ["mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"]) {
      for (const f of [
        "ic_launcher.png",
        "ic_launcher_round.png",
        "ic_launcher_foreground.png",
      ]) {
        assert.ok(
          existsSync(path.join(RES, `mipmap-${d}`, f)),
          `mipmap-${d}/${f} em falta`,
        );
      }
    }
  });

  it("XMLs adaptivos usam foreground da marca + monochrome (tema Android13+)", () => {
    for (const f of ["ic_launcher.xml", "ic_launcher_round.xml"]) {
      const xml = bytes(
        `android/app/src/main/res/mipmap-anydpi-v26/${f}`,
      ).toString("utf8");
      assert.match(xml, /@color\/ic_launcher_background/);
      assert.match(xml, /@mipmap\/ic_launcher_foreground/);
      assert.match(xml, /<monochrome\s+android:drawable="@mipmap\/ic_launcher_foreground"/);
    }
  });

  it("splash em todas as densidades e orientações", () => {
    assert.ok(
      existsSync(path.join(RES, "drawable", "splash.png")),
      "drawable/splash.png em falta",
    );
    for (const orient of ["port", "land"]) {
      for (const d of ["mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"]) {
        assert.ok(
          existsSync(path.join(RES, `drawable-${orient}-${d}`, "splash.png")),
          `drawable-${orient}-${d}/splash.png em falta`,
        );
      }
    }
  });

  it("sem sobras genéricas do template Android Studio", () => {
    for (const f of [
      "drawable/ic_launcher_background.xml",
      "drawable-v24/ic_launcher_foreground.xml",
    ]) {
      assert.ok(
        !existsSync(path.join(RES, f)),
        `${f} é sobra genérica não referenciada — remover`,
      );
    }
  });

  it("pixels: legacy = tile azul oficial · adaptivo = transparente no canto", async () => {
    const sharp = (await import("sharp")).default;
    const legacy = await sharp(path.join(RES, "mipmap-mdpi", "ic_launcher.png"))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const [r, g, b] = legacy.data;
    assert.ok(
      Math.abs(r - 0x25) < 12 && Math.abs(g - 0x63) < 12 && Math.abs(b - 0xeb) < 12,
      `canto do launcher = rgb(${r},${g},${b}) — esperado o azul oficial #2563EB (placeholder genérico?)`,
    );
    const fg = await sharp(
      path.join(RES, "mipmap-mdpi", "ic_launcher_foreground.png"),
    )
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    assert.equal(
      fg.data[3],
      0,
      "canto do foreground adaptivo deve ser transparente",
    );
  });
});
