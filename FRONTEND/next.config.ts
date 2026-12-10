import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // No generar archivos de instrucciones para agentes dentro del proyecto.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  // Proxy al backend FastAPI: el navegador llama a /api/backend/* en su mismo origen, así
  // que no depende de la lista de CORS del backend (que solo admite localhost:3000).
  async rewrites() {
    const backendUrl = (process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8000").replace(/\/+$/, "");
    return [{ source: "/api/backend/:path*", destination: `${backendUrl}/:path*` }];
  },
  turbopack: {
    resolveAlias: {
      // @meshsdk/react 2.0.0-beta.2 trae copias anidadas de libsodium-wrappers-sumo 0.7.16,
      // cuyo build ESM importa "./libsodium-sumo.mjs", un archivo que no viene en ese
      // paquete: Turbopack no lo resuelve y el build falla. Se apuntan todas las
      // importaciones a la 0.8.4 de la raíz (la que usa @meshsdk/core 2.0.1), que importa
      // "libsodium-sumo" como paquete y sí resuelve. Misma API pública.
      "libsodium-wrappers-sumo": "./node_modules/libsodium-wrappers-sumo",
    },
  },
};

// El plugin busca la configuración de peticiones en src/i18n/request.ts.
const withNextIntl = createNextIntlPlugin();

export default withNextIntl(nextConfig);
