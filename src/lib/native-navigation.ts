/**
 * Política de navegação NATIVA — distinção interna × externa.
 *
 * Espelha `server.allowNavigation` do capacitor.config.ts (HostMask do
 * Capacitor): o WebView só carrega hosts desta família; todo o resto é
 * aberto FORA do app pelo sistema (Bridge.launchIntent → ACTION_VIEW).
 *
 * REGRA: allowlist FECHADA — nunca derivar este conjunto de entrada do
 * usuário ou de links externos. Isso impede que um link malicioso
 * transforme o app em navegador sem restrição.
 *
 * Família interna (mesmo deploy Next):
 *   elicani.site        → marketing/marketplace (apex)
 *   app.elicani.site    → autenticação + painel do lojista
 *   <slug>.elicani.site → vitrines públicas das lojas
 */

/** Entradas de `server.allowNavigation` — o teste garante o espelho. */
export const INTERNAL_HOSTS = ["elicani.site", "*.elicani.site"] as const;

/**
 * `true` quando a URL deve permanecer dentro do app/PWA:
 * caminhos relativos (mesmo documento) e hosts da família elicani.
 *
 * Lookalikes NÃO passam: "evil-elicani.site" (hífen), "elicani.site.evil.com"
 * (host real é evil.com) e subdomínios de terceiros caem fora. Schemes que
 * não navegam (javascript:, data:, mailto:) também são recusados.
 */
export function isInternalElicaniUrl(raw: string): boolean {
  if (!raw) return false;
  // Caminho/âncora/query relativa → resolve no host atual (já permitido).
  if (/^[/#?]/.test(raw)) return true;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return false;
    const host = url.hostname.toLowerCase();
    return host === "elicani.site" || host.endsWith(".elicani.site");
  } catch {
    return false;
  }
}
