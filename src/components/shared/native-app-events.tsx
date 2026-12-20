"use client";

import { useEffect, useRef } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { isInternalElicaniUrl } from "@/lib/native-navigation";

/**
 * Ponte de eventos NATIVOS — só roda no app (Android/Capacitor).
 *
 *  • backButton → percorre o HISTÓRICO do WebView; na raiz, fecha o app.
 *    Sem este listener o plugin do Capacitor apenas engole o back na raiz
 *    (nunca sai) — e sem o plugin o Activity fecha sem percorrer histórico.
 *
 *  • appUrlOpen (app já aberto) + App.getLaunchUrl (aberto frio pelo deep
 *    link) → navega a URL DENTRO do app. A contenção é garantida em duas
 *    camadas: aquí pela política isInternalElicaniUrl e nativamente pelo
 *    allowlist de server.allowNavigation (host externo vira ACTION_VIEW).
 *
 * Em web/PWA não registra nada (a PWA navega em contexto único por padrão).
 */
export function NativeAppEvents() {
  const lastHandled = useRef<{ url: string; at: number } | null>(null);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let disposed = false;
    const handles: Array<{ remove: () => Promise<void> }> = [];

    const openDeepLink = (url: string) => {
      // Dedup: appUrlOpen é evento "retido" e o launchUrl frio pode chegar
      // junto — mesma URL em sequência imediata navega uma vez só.
      const now = Date.now();
      const last = lastHandled.current;
      if (last && last.url === url && now - last.at < 2000) return;
      if (window.location.href === url) return;
      lastHandled.current = { url, at: now };
      // Política: internos (família elicani) navegam DENTRO do app.
      // Externos http(s) só existiriam por manifesto fora desta lista — o
      // assign dispara shouldOverrideUrlLoading → Bridge.launchIntent →
      // ACTION_VIEW e o sistema abre FORA. Schemes perigosos
      // (javascript:, data:) são descartados sem navegar.
      if (!isInternalElicaniUrl(url) && !/^https?:\/\//i.test(url)) return;
      window.location.assign(url);
    };

    (async () => {
      const back = await App.addListener("backButton", ({ canGoBack }) => {
        if (canGoBack) window.history.back();
        else void App.exitApp();
      });
      const deep = await App.addListener("appUrlOpen", ({ url }) =>
        openDeepLink(url),
      );
      handles.push(back, deep);
      if (disposed) {
        back.remove();
        deep.remove();
        return;
      }
      const launch = await App.getLaunchUrl();
      if (launch?.url) openDeepLink(launch.url);
    })();

    return () => {
      disposed = true;
      for (const handle of handles) void handle.remove();
    };
  }, []);

  return null;
}
