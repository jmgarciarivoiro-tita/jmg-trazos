// Prefijo de la app cuando corre en GitHub Pages (ej. "/jmg-trazos"). Vacío en local.
export const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";

// URL absoluta de una ruta de la app, para los redirects de login.
export const urlApp = (ruta: string) => `${window.location.origin}${BASE}${ruta}`;
