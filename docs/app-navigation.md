# Navegação do app Android (WebView) — política interna × externa

Este documento descreve como o app Elicani mantém **toda a navegação interna
dentro do próprio app** e abre **apenas destinos externos fora dele** (WhatsApp,
redes sociais, sites de terceiros).

## Causa-raiz do bug original

O Capacitor decide cada navegação em `Bridge.launchIntent()`
(`node_modules/@capacitor/android/.../Bridge.java`), chamado por
`shouldOverrideUrlLoading`:

```java
if (!isAllowedOrigin(url)) {
    startActivity(new Intent(Intent.ACTION_VIEW, url)); // → abre o Chrome
    return true;                                        // → bloqueia no WebView
}
return false;                                           // → fica no app
```

`isAllowedOrigin` só aceita a origem exata de `server.url` **mais** os hosts de
`server.allowNavigation` — que **não existia** na config. Resultado: qualquer
cross-host (`elicani.site` → `<slug>.elicani.site` nos cards de loja;
`/login`, `/signup` → `app.elicani.site`) escapava para o Chrome.

## Estratégia

### Internos (ficam no app)

Allowlist **fechada** em `capacitor.config.ts`:

```ts
server: {
  url: "https://elicani.site/stores",
  allowNavigation: ["elicani.site", "*.elicani.site"],
}
```

- `elicani.site` explícito — o `HostMask` `*.x` **não** casa o apex;
- `*.elicani.site` cobre `app.elicani.site` (auth/painel) e
  `<slug>.elicani.site` (vitrines) — todos servem este mesmo deploy Next;
- a espelhamento é garantido por `src/lib/native-navigation.test.ts`.

Nenhum componente usa `target="_blank"` ou `window.open` para URL interna:

| Link | Arquivo | Política |
| --- | --- | --- |
| "Powered by Elicani" | `storefront/store-shell.tsx` | interno, sem `target` |
| URL pública da loja | `catalog/catalog-identity.tsx` | interno, sem `target` |
| Linha do painel (URL loja) | `app/(dashboard)/page.tsx` | interno, sem `target` |
| Card "Ver loja" | `marketplace/store-card.tsx` | `<a>` cross-origin, mesmo contexto |

### Externos (saem do app)

`wa.me` (comprar/investigar), redes sociais e sites de terceiros **não** estão
na allowlist → `launchIntent` dispara `ACTION_VIEW` → o sistema abre fora
(WhatsApp/Chrome/social). `target="_blank"`/`window.open` nesses casos só
expressam a intenção de sair; o `window.open` do checkout para `wa.me` é
mantido de propósito.

## Back button

`@capacitor/app` + `src/components/shared/native-app-events.tsx`:

- `backButton` → `history.back()` enquanto houver histórico **interno**
  (links externos nunca entram no histórico, pois `launchIntent` retorna
  `true` e não empurra entrada);
- na raiz → `App.exitApp()`. Sem o listener, o plugin do Capacitor engole o
  back na raiz e o app nunca fecha.

## Deep links (App Links)

- `AndroidManifest.xml`: dois `intent-filter android:autoVerify` separados —
  (`elicani.site` + `app.elicani.site`) e (`*.elicani.site`) — para que falha
  de verificação do curinga não invalide o apex;
- `public/.well-known/assetlinks.json`: declarado para `site.elicani.app` +
  fingerprint do certificado de upload atual;
- fluxo JS: `appUrlOpen` (app aberto) + `App.getLaunchUrl()` (aberto frio),
  com dedup, em `native-app-events.tsx`. `launchMode="singleTask"` já estava
  no manifesto.

> **Play App Signing**: ao ativar no Play Console, o Play passa a assinar com
> outro certificado — adicionar o fingerprint do Play em
> `assetlinks.json` (o de upload deixa de valer para URLs públicas).

## Verificações

- `npm test` — suíte `src/lib/native-navigation.test.ts` (allowlist,
  componentes sem escape interno, política externa preservada, manifesto,
  assetlinks, ponte nativa);
- CI — passo "Política de navegação" confere o `capacitor.config.json`
  gerado dentro do APK/AAB;
- dispositivo — matriz manual: Ver loja/produto/Criar loja dentro do app,
  WhatsApp fora, back percorre histórico, deep link de fora abre no app.

## PWA

Sem `target="_blank"` interno, a navegação interna permanece na mesma janela
da PWA; a allowlist não afeta a web (é específica do `Bridge` Android).
