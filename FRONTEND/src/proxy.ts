import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

// Redirige las rutas sin prefijo (p. ej. "/") al locale correspondiente.
export default createMiddleware(routing);

export const config = {
  // Todo menos /api, /trpc, /_next, /_vercel y los archivos con punto.
  matcher: "/((?!api|trpc|_next|_vercel|.*\\..*).*)",
};
