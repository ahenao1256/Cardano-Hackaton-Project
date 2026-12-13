import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // No generar archivos de instrucciones para agentes dentro del proyecto.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // El proxy de los rewrites corta a los 30 s por defecto. Una tarea del agente puede
    // tardar más: el backend espera hasta 75 s a que se confirme un pago anterior. Se sube
    // a 120 s, el mismo límite que pone Vercel a un rewrite externo.
    proxyTimeout: 120_000,
  },
  // Proxy al backend FastAPI: el navegador llama a /api/backend/* en su mismo origen, así
  // que no depende de la lista de CORS del backend (que solo admite localhost:3000).
  async rewrites() {
    const backendUrl = (process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8000").replace(/\/+$/, "");
    // Proxy a Koios para la capa on-chain: Koios no devuelve Access-Control-Allow-Origin a
    // orígenes ajenos (probado desde el navegador), así que el navegador lo consulta aquí.
    const koiosUrl = (process.env.KOIOS_URL || "https://preprod.koios.rest/api/v1").replace(/\/+$/, "");
    return [
      { source: "/api/backend/:path*", destination: `${backendUrl}/:path*` },
      { source: "/api/koios/:path*", destination: `${koiosUrl}/:path*` },
    ];
  },
  turbopack: {
    resolveAlias: {
      // @meshsdk/react 2.0.0-beta.2 trae copias anidadas de libsodium-wrappers-sumo 0.7.16,
      // cuyo build ESM importa "./libsodium-sumo.mjs", un archivo que no viene en ese
      // paquete: Turbopack no lo resuelve y el build falla. Se apuntan todas las
      // importaciones a la 0.8.4 de la raíz (la que usa @meshsdk/core 2.0.1), que importa
      // "libsodium-sumo" como paquete y sí resuelve. Misma API pública.
      "libsodium-wrappers-sumo": "./node_modules/libsodium-wrappers-sumo",
      // tx3-sdk trae `await import("fs/promises")` en Protocol.fromFile (solo Node). La capa
      // on-chain no lo usa; en el navegador se resuelve a un módulo vacío.
      "fs/promises": { browser: "./src/lib/chain/empty-module.ts" },
    },
  },
};

// El plugin busca la configuración de peticiones en src/i18n/request.ts.
const withNextIntl = createNextIntlPlugin();

export default withNextIntl(nextConfig);
