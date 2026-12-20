import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { INTERNAL_HOSTS, isInternalElicaniUrl } from "./native-navigation.ts";

/**
 * Política de navegação nativa — a ÚNICA regra de interno×externo.
 *
 * Contexto: o app Android era "atalho de site" — cards de loja e redirects
 * de /login·/signup cruzavam host (elicani.site → <slug>.elicani.site →
 * app.elicani.site) e o Capacitor, sem server.allowNavigation, abria o
 * Chrome via Bridge.launchIntent(ACTION_VIEW). Estes testes travam:
 *   1. a semântica da allowlist (HostMask espelhado no config);
 *   2. o allowlist de fato em capacitor.config.ts;
 *   3. ausência de target=_blank em links INTERNOS nos componentes;
 *   4. política EXTERNA preservada (WhatsApp/redes sociais saem sim);
 *   5. deep links (manifesto + assetlinks) e a ponte de back/deep-link.
 *
 * Roda com `npm test` (cwd = raiz do repositório).
 */
const ROOT = process.cwd();

function file(relative: string): string {
  return readFileSync(path.join(ROOT, relative), "utf8");
}

describe("native: isInternalElicaniUrl (allowlist fechada)", () => {
  it("internos: apex, app, lojas, www e caminhos relativos", () => {
    assert.ok(isInternalElicaniUrl("https://elicani.site/stores"));
    assert.ok(isInternalElicaniUrl("https://app.elicani.site/login"));
    assert.ok(isInternalElicaniUrl("https://app.elicani.site/signup"));
    assert.ok(isInternalElicaniUrl("https://shop.elicani.site/store/shop"));
    assert.ok(
      isInternalElicaniUrl(
        "https://vis-test-store.elicani.site/store/vis-test-store/products/x",
      ),
    );
    assert.ok(isInternalElicaniUrl("https://www.elicani.site/faq"));
    assert.ok(isInternalElicaniUrl("/stores/products"));
    assert.ok(isInternalElicaniUrl("#rodape"));
    assert.ok(isInternalElicaniUrl("?page=2"));
  });

  it("lookalikes e domínios de terceiros NÃO são internos", () => {
    assert.ok(!isInternalElicaniUrl("https://evil-elicani.site/"));
    assert.ok(!isInternalElicaniUrl("https://elicani.site.evil.com/"));
    assert.ok(!isInternalElicaniUrl("https://notelicani.site/"));
    assert.ok(!isInternalElicaniUrl("https://sub.elicani.site.evil.com/"));
    assert.ok(!isInternalElicaniUrl("https://wa.me/5511999999999"));
    assert.ok(!isInternalElicaniUrl("https://www.instagram.com/x"));
    assert.ok(!isInternalElicaniUrl("https://github.com/ecstore70"));
    assert.ok(!isInternalElicaniUrl("https://supabase.co"));
  });

  it("schemes que não navegam são recusados", () => {
    assert.ok(!isInternalElicaniUrl("javascript:alert(1)"));
    assert.ok(!isInternalElicaniUrl("data:text/html,<h1>x"));
    assert.ok(!isInternalElicaniUrl("mailto:a@b.c"));
    assert.ok(!isInternalElicaniUrl("whatsapp://send"));
    assert.ok(!isInternalElicaniUrl(""));
  });
});

describe("native: server.allowNavigation espelha a política", () => {
  it("capacitor.config.ts declara exatamente a família interna", () => {
    const config = file("capacitor.config.ts");
    for (const host of INTERNAL_HOSTS) {
      assert.ok(
        config.includes(`"${host}"`),
        `capacitor.config.ts sem o host interno "${host}"`,
      );
    }
    assert.match(config, /allowNavigation:\s*\[/);
    // Sem allowlist a navegação cross-host volta para o Chrome (regressão
    // do bug original): a lista não pode sumir.
    assert.ok(INTERNAL_HOSTS.length >= 2, "família interna incompleta");
  });

  it("plugin App instalado (back button + deep links)", () => {
    const pkg = JSON.parse(file("package.json"));
    assert.ok(pkg.dependencies["@capacitor/app"], "@capacitor/app ausente");
  });
});

describe("native: links internos nunca abrem browser/aba", () => {
  it("store-shell: atribuição 'Powered by' sem target=_blank", () => {
    const src = file("src/components/storefront/store-shell.tsx");
    assert.doesNotMatch(
      src,
      /href="https:\/\/elicani\.site"\s+target="_blank"/,
      "link interno com target=_blank → Chrome/aba nova",
    );
    assert.match(src, /href="https:\/\/elicani\.site"/);
  });

  it("catalog-identity: URL pública da loja sem target=_blank", () => {
    const src = file("src/components/catalog/catalog-identity.tsx");
    assert.doesNotMatch(
      src,
      /href=\{publicUrl\}\s+target="_blank"/,
      "URL de loja (família elicani) com target=_blank",
    );
  });

  it("dashboard: URL pública sem target=_blank", () => {
    const src = file("src/app/app/(dashboard)/page.tsx");
    assert.doesNotMatch(
      src,
      /href=\{href\}\s+target="_blank"/,
      "linha do painel com target=_blank para href interno",
    );
  });

  it("store-card: card do marketplace navega no mesmo contexto", () => {
    const src = file("src/components/marketplace/store-card.tsx");
    assert.match(src, /href=\{storePublicUrl\(store\.slug\)\}/);
    assert.doesNotMatch(src, /target="_blank"/);
  });
});

describe("native: política externa preservada (sai do app)", () => {
  it("WhatsApp mantém target=_blank (intenção de sair)", () => {
    const purchase = file("src/components/storefront/product-purchase.tsx");
    assert.match(purchase, /href=\{inquiryHref\}\s+target="_blank"/);
    const shell = file("src/components/storefront/store-shell.tsx");
    assert.match(shell, /href=\{whatsappHref\}\s+target="_blank"/);
  });

  it("checkout abre o wa.me fora: assign no app, window.open na web", () => {
    const src = file("src/components/storefront/checkout-provider.tsx");
    assert.match(src, /https:\/\/wa\.me\/\$\{whatsappDigits\}/);
    assert.match(src, /Capacitor\.isNativePlatform\(\)/);
    // No app: assign → shouldOverrideUrlLoading → launchIntent → ACTION_VIEW
    // (window.open sem onCreateWindow pode ser engolido pelo WebView).
    assert.match(src, /window\.location\.assign\(whatsappUrl\)/);
    assert.match(src, /window\.open\(whatsappUrl, "_blank"/);
  });

  it("redes sociais mantêm target=_blank", () => {
    const shell = file("src/components/storefront/store-shell.tsx");
    assert.match(shell, /href=\{href\}\s+target="_blank"\s*\n\s*rel="noreferrer"/);
  });
});

describe("native: deep links (App Links)", () => {
  const manifest = file("android/app/src/main/AndroidManifest.xml");

  it("dois filtros autoVerify: apex+app e curinga de lojas", () => {
    assert.ok((manifest.match(/android:autoVerify="true"/g) ?? []).length >= 2);
    assert.match(manifest, /android:host="elicani\.site"/);
    assert.match(manifest, /android:host="app\.elicani\.site"/);
    assert.match(manifest, /android:host="\*\.elicani\.site"/);
    assert.match(manifest, /android:name="android\.intent\.action\.VIEW"/);
  });

  it("assetlinks.json declarando site.elicani.app + certificado atual", () => {
    const json = JSON.parse(file("public/.well-known/assetlinks.json"));
    const target = json[0].target;
    assert.equal(target.package_name, "site.elicani.app");
    assert.ok(
      target.sha256_cert_fingerprints[0].startsWith("B2:F0:E5:23"),
      "fingerprint do certificado de upload ausente",
    );
    assert.ok(
      json[0].relation.includes("delegate_permission/common.handle_all_urls"),
    );
  });
});

describe("native: ponte de back button + deep link", () => {
  const src = file("src/components/shared/native-app-events.tsx");

  it("backButton: histórico na raiz; appUrlOpen/getLaunchUrl navegam", () => {
    assert.match(src, /App\.addListener\("backButton"/);
    assert.match(src, /window\.history\.back\(\)/);
    assert.match(src, /App\.exitApp\(\)/);
    assert.match(src, /App\.addListener\("appUrlOpen"/);
    assert.match(src, /App\.getLaunchUrl\(\)/);
    assert.match(src, /isInternalElicaniUrl/);
  });

  it("montado no root layout (todas as rotas)", () => {
    const layout = file("src/app/layout.tsx");
    assert.match(layout, /<NativeAppEvents \/>/);
  });
});
