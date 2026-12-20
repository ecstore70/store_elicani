/**
 * Versão dos assets de marca servidos pela WEB.
 *
 * Acrescentada como `?v=` aos URLs de ícone da plataforma (PLATFORM_ICONS
 * e manifest PWA): browsers e crawlers cacheiam ícones agressivamente por
 * host — ao mudar qualquer imagem oficial da marca, bump desta string e
 * todos os superfícies (favicon, apple-touch, instalação PWA) buscam os
 * bytes novos sob URL novo, sem depender de invalidação de cache.
 *
 * Os assets do app Android (launcher/splash) são compilados dentro do
 * APK/AAB e NÃO usam esta versão — lá o update chega com o próprio build.
 */
export const BRAND_ASSET_VERSION = "2026-12-20";
