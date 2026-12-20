import type { CapacitorConfig } from "@capacitor/cli";

/**
 * App nativo Elicani (Android) — casca WebView que carrega o site de
 * produção.
 *
 * A fonte da verdade continua sendo o Next.js publicado: SSR/PPR, proxy e
 * Supabase Auth não são compatíveis com `output: export`, então o app
 * NÃO empacota uma cópia estática do site — ele abre
 * `https://elicani.site/stores` (marketplace) direto do servidor.
 * `webDir` (public/) é apenas o conteúdo local copiado por `cap sync`.
 *
 * Identidade:
 *   appId   → namespace estável do Play Store (nunca pode mudar depois)
 *   appName → rótulo exibido no launcher/Play
 */
const config: CapacitorConfig = {
  appId: "site.elicani.app",
  appName: "Elicani",
  webDir: "public",
  server: {
    url: "https://elicani.site/stores",
    /**
     * Política de navegação interna (Bridge.isAllowedOrigin + HostMask):
     * SOMENTE estes hosts carregam dentro do WebView — `*.elicani.site`
     * cobre subdomínios de loja e `app.elicani.site` (auth/painel), que
     * servem este mesmo app; `elicani.site` explícito porque o HostMask
     * "*.x" não casa o apex. Qualquer outro destino (wa.me, redes sociais,
     * sites externos) vira intent do sistema (ACTION_VIEW) e abre FORA do
     * app — nenhum Chrome interno, nenhum host arbitrário liberado.
     */
    allowNavigation: ["elicani.site", "*.elicani.site"],
  },
};

export default config;
