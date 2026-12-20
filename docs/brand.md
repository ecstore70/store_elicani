# Marca Elicani — fonte única dos ícones

Toda a identidade visual (web, PWA e app Android) sai de **um único lugar**:

```
scripts/generate-brand.mjs   ← única fonte de verdade
├── símbolo cart-"e"  (vetor traçado da arte oficial de referência)
├── wordmark "Elicani" (Poppins Black, OFL, outline para paths)
└── paleta: #2563EB · #0F172A · #F8FAFC · #FFFFFF
```

Nada é editado à mão: rodar o script **sobrescreve** todos os derivados.

## Gerar / regenerar

```bash
npm run brand            # node scripts/generate-brand.mjs
npx cap sync android     # copiar web assets para android/app/src/main/assets
```

## O que o script gera

| Superfície | Arquivos |
| --- | --- |
| Web — logo/símbolo SVG | `public/brand/elicani-*.svg` |
| Web — PWA / install | `public/brand/elicani-icon-192.png`, `elicani-icon-512.png` |
| Web — apple-touch | `public/brand/elicani-apple-icon.png` |
| Web — favicon | `public/brand/elicani-favicon.ico` **e** `public/favicon.ico` (bytes idênticos) |
| Web — OG/social | `public/brand/elicani-og.png` |
| React — `<Logo/>` | `src/lib/brand/logo-paths.ts` |
| Android — launcher legacy | `android/.../res/mipmap-{mdpi…xxxhdpi}/ic_launcher[_round].png` (tile azul + marca branca) |
| Android — adaptivo | `mipmap-*/ic_launcher_foreground.png` (só a marca, dentro da zona segura Ø66dp/108dp) + cor `#2563EB` em `values/ic_launcher_background.xml` |
| Android — splash | `drawable[-port|-land]-*/splash.png` (fundo branco + marca azul, estático, dimensões preservadas) |

## Regras arquiteturais (travadas por `src/lib/brand/brand-assets.test.ts`)

1. **Proibido** file-convention de ícone em `src/app/` (`favicon.ico`,
   `icon.svg`, `apple-icon.png`): o Next as anteponderia às declarações da
   loja e o favicon do comerciante perderia sempre.
2. A declaração oficial no `<head>` é o objeto `PLATFORM_ICONS`
   (`src/lib/stores/metadata.ts`), herdados pelas páginas sem branding
   próprio.
3. Todos os URLs de ícone da plataforma carregam `?v=BRAND_ASSET_VERSION`
   (`src/lib/brand/version.ts`) — **bump nessa string a cada mudança de
   imagem da marca** para nenhum browser/crawler servir cache antigo.
4. O manifest PWA (`src/app/manifest.ts`) usa apenas
   `/brand/elicani-icon-*` com versão:192 `any`, 512 `any`, 512 `maskable`.
5. O Android não tem service worker nem cache de ícone: o launcher/splash
   novos chegam embutidos no próximo APK/AAB; a web atualiza pelo `?v=`.

## Checklist após mudar a marca

1. Edite `scripts/generate-brand.mjs` (vetores/paleta) — nunca os derivados.
2. `npm run brand`
3. `npx cap sync android`
4. `npm test` (brand-assets.test.ts valida web + Android)
5. Build e release: `gh workflow run android-release.yml`
