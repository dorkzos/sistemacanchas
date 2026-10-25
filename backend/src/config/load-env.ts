import { config } from 'dotenv';

/**
 * Carga backend/.env antes de importar los modulos que leen configuracion al
 * inicializarse (zona horaria, carpeta de comprobantes, limites de archivo).
 */
config({ quiet: true });
