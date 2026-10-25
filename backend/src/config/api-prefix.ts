/**
 * Prefijo HTTP real de la API. Se usa tanto para configurar Nest como para
 * construir las URLs publicas que se devuelven al frontend.
 */
export function prefijoApi(): string {
  const configurado = (process.env.API_PREFIX || 'api')
    .trim()
    .replace(/^\/+|\/+$/g, '');
  return configurado || 'api';
}

/** Ruta publica absoluta (desde la raiz del servidor) para una ruta interna. */
export function rutaPublicaApi(ruta: string): string {
  const normalizada = ruta.startsWith('/') ? ruta : `/${ruta}`;
  return `/${prefijoApi()}${normalizada}`;
}
