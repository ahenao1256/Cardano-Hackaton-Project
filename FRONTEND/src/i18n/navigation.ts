import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

// Envoltorios de la navegación de Next que respetan el locale activo.
export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);
