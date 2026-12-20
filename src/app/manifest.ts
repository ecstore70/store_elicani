import type { MetadataRoute } from "next";
import { BRAND_ASSET_VERSION } from "../lib/brand/version.ts";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Elicani",
    short_name: "Elicani",
    description:
      "Elicani gives your business its own storefront. Products, customers and orders in one place — in any currency.",
    start_url: "/",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#2563eb",
    // `?v=` = BRAND_ASSET_VERSION: manifest e ícones sempre rebuscam os
    // bytes oficiais após mudança de marca (ver src/lib/brand/version.ts).
    icons: [
      {
        src: `/brand/elicani-icon-192.png?v=${BRAND_ASSET_VERSION}`,
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: `/brand/elicani-icon-512.png?v=${BRAND_ASSET_VERSION}`,
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: `/brand/elicani-icon-512.png?v=${BRAND_ASSET_VERSION}`,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
