# Build Android assinado (APK + AAB) via GitHub Actions

Fluxo: **GitHub Actions → APK de teste + AAB do Google Play assinados com o
keystore de produção**. O keystore nunca entra no repositório: é
reconstituído em `$RUNNER_TEMP` a partir de um secret, usado apenas pelos
passos Gradle de release e removido ao final (mesmo em falha).

## Arquivos deste setup

| Arquivo | Papel |
| --- | --- |
| `.github/workflows/android-release.yml` | Workflow de release assinado |
| `capacitor.config.ts` | Config do Capacitor — `appId site.elicani.app`, `appName Elicani`, WebView carrega `https://elicani.site/stores` (a produção é a fonte da verdade) |
| `android/` | Projeto Android (Capacitor 9.2 · Gradle 9.8.2 · AGP 9.4.1 · minSdk 26 · compileSdk 37) |
| `android/app/build.gradle` | Assinatura de release via variáveis de ambiente + `versionCode`/`versionName` sobrescrevíveis por `-P` |
| `.gitignore` | Bloqueia `*.keystore`, `*.keystore.b64`, `*.jks` |

## 1. Configuração única — Secrets (manual)

GitHub → **Settings → Secrets and variables → Actions → Secrets**:

| Secret | Valor de onde vem |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Conteúdo completo de `elicani-release.keystore.b64` (local: `~/elicani-android-signing/` — fora do repositório) |
| `ANDROID_KEYSTORE_PASSWORD` | Senha escolhida na criação do keystore (20/12/2026) |
| `ANDROID_KEY_ALIAS` | `elicani` |
| `ANDROID_KEY_PASSWORD` | Senha da chave privada (geralmente igual à do keystore) |

Comandos equivalentes com `gh` (os valores nunca aparecem em log):

```bash
gh secret set ANDROID_KEYSTORE_BASE64 < ~/elicani-android-signing/elicani-release.keystore.b64
gh secret set ANDROID_KEY_ALIAS --body elicani
gh secret set ANDROID_KEYSTORE_PASSWORD   # digita a senha ao ser solicitado
gh secret set ANDROID_KEY_PASSWORD        # digita a senha ao ser solicitado
```

**Nunca:** commitar o keystore ou o `.b64`, colocar senhas em código,
Gradle, workflow ou `.env`, ou compartilhar os valores em chat/issues.

## 2. Variáveis públicas opcionais — Actions → Variables

O build de CI hoje **não exige** nenhuma variável (verificado: o build
passa sem Supabase). Estas existem para sobrescrever os fallbacks já
embutidos no workflow:

| Variable | Uso |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Só se uma página **estática** futura buscar Supabase no build (o erro `Missing environment variable: …` dirá qual configurar). Origem: `.env.local` / Vercel |
| `NEXT_PUBLIC_SITE_URL` | Fallback do workflow: `https://app.elicani.site` |
| `NEXT_PUBLIC_MARKETING_URL` | Fallback do workflow: `https://elicani.site` |
| `NEXT_PUBLIC_STORE_DOMAIN` | Fallback do workflow: `elicani.site` |

São valores públicos (vais para o bundle do browser) — por isso *Variables*
e não *Secrets*.

## 3. Disparar um build

- **UI:** Actions → **Android Release (APK + AAB assinados)** →
  *Run workflow* → (opcional) `version_code` / `version_name`.
- **CLI:**

```bash
gh workflow run android-release.yml
gh workflow run android-release.yml -f version_code=2 -f version_name=1.0.1
gh run watch        # acompanha em tempo real
gh run download     # baixa os artefatos
```

## 4. Artefatos gerados

| Artefato | Conteúdo | Uso |
| --- | --- | --- |
| `elicani-release-aab` | `app-release.aab` | **Principal — Google Play** |
| `elicani-release-apk` | `app-release.apk` | Teste em dispositivo |

Retenção padrão do GitHub (90 dias). O upload só acontece depois da
**verificação de assinatura** (`apksigner verify` no APK + certificado
`META-INF/*.(RSA|DSA|EC)` no AAB) — um build sem assinatura falha antes de
virar artefato.

## 5. Versioning

O `build.gradle` preserva o padrão do Capacitor: `versionCode 1` /
`versionName "1.0"`. Para incrementar (o Play exige `versionCode`
crescente a cada release), use os **inputs do workflow** — o arquivo não
precisa ser editado:

```
version_code=2  →  ./gradlew -PversionCode=2 …
version_name=1.0.1  →  ./gradlew -PversionName=1.0.1 …
```

## 6. O que o fluxo faz por segurança

- Preflight: falha em segundos se algum secret estiver ausente (sem logar
  valores).
- Decodificação `variável → pipe → arquivo` (nunca `echo` do secret).
- `keytool -list` valida arquivo + senha + alias antes do Gradle, sem
  prompt interativo.
- Credenciais de assinatura declaradas **apenas** nos passos Gradle de
  release (`env:` por passo).
- `rm -f` do keystore com `if: always()` — remove mesmo se o build falhar.
- **Debug intocado:** continua com o keystore padrão do Android. Release
  local (sem `ANDROID_KEYSTORE_FILE`) também fica como antes.

**Nota — linter do AGP 9:** o lint do AGP 9.4.1 está com crash interno
neste projeto (`Index … out of bounds for length …` em
`AndroidLintWorkAction` — Google issue 463233710, *"Linter crashes since
AGP 9.0.0"*). Por isso o `lintRelease` explícito foi removido do workflow
e `lint.checkReleaseBuilds = false` está em `android/app/build.gradle`
(protege o `assembleRelease`, que rodaria o `lintVital` automático). O
check de release é o `assembleDebug` (projeto Android de ponta a ponta +
prova de que o caminho debug segue intacto), somado à verificação de
assinatura antes do upload. Reavaliar ao atualizar o AGP.

## 7. Build local (opcional)

Requer Android SDK (`ANDROID_HOME`) — **não roda no Termux** (sem SDK e
binários do SDK são x86_64). Em máquina com SDK:

```bash
npx cap sync android
cd android
ANDROID_KEYSTORE_FILE=/caminho/elicani-release.keystore \
ANDROID_KEYSTORE_PASSWORD=… ANDROID_KEY_ALIAS=elicani ANDROID_KEY_PASSWORD=… \
./gradlew assembleRelease bundleRelease
```

## 8. Pendências Google Play (fora deste fluxo)

1. Play Console → criar app → enviar o **AAB** do artefato
   `elicani-release-aab`.
2. Play App Signing: a chave de upload é o certificado deste keystore —
   extrair o fingerprint para cadastro no Play:

   ```bash
   keytool -list -v -keystore ~/elicani-android-signing/elicani-release.keystore -alias elicani
   ```

3. `assetlinks.json` (deep links de domínio) **não** é publicado por este
   fluxo — pendência do app nativo.
