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
};

// El plugin busca la configuración de peticiones en src/i18n/request.ts.
const withNextIntl = createNextIntlPlugin();

export default withNextIntl(nextConfig);
