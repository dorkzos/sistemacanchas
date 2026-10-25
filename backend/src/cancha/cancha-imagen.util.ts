import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { existsSync, mkdirSync, unlink } from 'fs';
import { diskStorage } from 'multer';
import { basename, join } from 'path';

/** Carpeta física donde se guardan las fotos (relativa a la carpeta del backend). */
export const DIR_IMAGENES = join(process.cwd(), 'uploads', 'canchas');

/** Ruta pública con la que se sirven las fotos (se guarda en la columna imagen_url). */
export const URL_IMAGENES = '/public/canchas/imagen';

export const TAMANO_MAX_IMAGEN = 5 * 1024 * 1024; // 5 MB

const EXTENSIONES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

/** Nombre de archivo que genera este módulo: uuid + extensión permitida. */
const NOMBRE_VALIDO = /^[A-Za-z0-9-]+\.(jpg|png|webp)$/;

export const opcionesSubidaImagen = {
  storage: diskStorage({
    destination: (
      _req: unknown,
      _file: unknown,
      cb: (error: Error | null, destino: string) => void,
    ) => {
      mkdirSync(DIR_IMAGENES, { recursive: true });
      cb(null, DIR_IMAGENES);
    },
    filename: (
      _req: unknown,
      file: { mimetype: string },
      cb: (error: Error | null, nombre: string) => void,
    ) => {
      cb(null, `${randomUUID()}${EXTENSIONES[file.mimetype]}`);
    },
  }),
  limits: { fileSize: TAMANO_MAX_IMAGEN },
  fileFilter: (
    _req: unknown,
    file: { mimetype: string },
    cb: (error: Error | null, aceptar: boolean) => void,
  ) => {
    if (!EXTENSIONES[file.mimetype]) {
      return cb(
        new BadRequestException('Formato no permitido. Usa JPG, PNG o WebP.'),
        false,
      );
    }
    cb(null, true);
  },
};

/** Devuelve la ruta física de una foto si el nombre es válido y el archivo existe. */
export function rutaImagen(nombre: string): string | null {
  if (!NOMBRE_VALIDO.test(nombre)) return null;
  const ruta = join(DIR_IMAGENES, nombre);
  return existsSync(ruta) ? ruta : null;
}

/** Borra del disco la foto asociada a una imagen_url (ignora si no existe). */
export function borrarImagen(imagenUrl?: string | null): void {
  if (!imagenUrl || !imagenUrl.startsWith(URL_IMAGENES)) return;
  borrarArchivo(basename(imagenUrl));
}

/** Borra un archivo de la carpeta de fotos por su nombre. */
export function borrarArchivo(nombre?: string): void {
  if (!nombre || !NOMBRE_VALIDO.test(nombre)) return;
  unlink(join(DIR_IMAGENES, nombre), () => undefined);
}
