import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { readFileSync, unlinkSync, existsSync, mkdirSync } from 'fs';
import { diskStorage } from 'multer';
import { basename, extname, join, resolve, sep } from 'path';

export type ArchivoComprobante = Express.Multer.File & {
  /** El servicio lo marca solo después de confirmar la transacción. */
  comprobanteConfirmado?: boolean;
};

const carpetaConfigurada =
  process.env.UPLOAD_DIR_COMPROBANTES || process.env.UPLOAD_DIR;

/** Carpeta física de comprobantes subidos por los clientes. */
export const DIR_COMPROBANTES = resolve(
  carpetaConfigurada || join(process.cwd(), 'uploads', 'comprobantes'),
);

const megasConfigurados = Number(process.env.MAX_UPLOAD_MB);
export const TAMANO_MAX_COMPROBANTE =
  (Number.isFinite(megasConfigurados) && megasConfigurados > 0
    ? megasConfigurados
    : 5) *
  1024 *
  1024;

const EXTENSIONES_PERMITIDAS: Record<string, string[]> = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/jpg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'application/pdf': ['.pdf'],
};

export const MIME_POR_EXTENSION: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
};

export const opcionesComprobante = {
  storage: diskStorage({
    destination: (
      _req: unknown,
      _file: unknown,
      callback: (error: Error | null, destino: string) => void,
    ) => {
      mkdirSync(DIR_COMPROBANTES, { recursive: true });
      callback(null, DIR_COMPROBANTES);
    },
    filename: (
      _req: unknown,
      file: { mimetype: string; originalname: string },
      callback: (error: Error | null, nombre: string) => void,
    ) => {
      const extension = extname(file.originalname ?? '').toLowerCase();
      callback(null, `${randomUUID()}${extension}`);
    },
  }),
  limits: { fileSize: TAMANO_MAX_COMPROBANTE, files: 1 },
  fileFilter: (
    _req: unknown,
    file: { mimetype: string; originalname: string },
    callback: (error: Error | null, aceptar: boolean) => void,
  ) => {
    if (!EXTENSIONES_PERMITIDAS[file.mimetype]) {
      return callback(
        new BadRequestException(
          'Formato no permitido. Sube una imagen JPG, PNG, WebP o un PDF.',
        ),
        false,
      );
    }
    const extension = extname(file.originalname ?? '').toLowerCase();
    if (!EXTENSIONES_PERMITIDAS[file.mimetype]?.includes(extension)) {
      return callback(
        new BadRequestException(
          'La extensión del comprobante no coincide con su tipo de archivo.',
        ),
        false,
      );
    }
    return callback(null, true);
  },
};

function firmaValida(ruta: string, extension: string): boolean {
  let contenido: Buffer;
  try {
    contenido = readFileSync(ruta).subarray(0, 12);
  } catch {
    return false;
  }
  if (extension === '.pdf') {
    return contenido.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (extension === '.jpg' || extension === '.jpeg') {
    return (
      contenido[0] === 0xff &&
      contenido[1] === 0xd8 &&
      contenido[2] === 0xff
    );
  }
  if (extension === '.png') {
    return (
      contenido[0] === 0x89 &&
      contenido[1] === 0x50 &&
      contenido[2] === 0x4e &&
      contenido[3] === 0x47 &&
      contenido[4] === 0x0d &&
      contenido[5] === 0x0a &&
      contenido[6] === 0x1a &&
      contenido[7] === 0x0a
    );
  }
  if (extension === '.webp') {
    return (
      contenido.subarray(0, 4).toString('ascii') === 'RIFF' &&
      contenido.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

/**
 * Verifica que el contenido coincida con la extensión declarada. Si no,
 * elimina el archivo para no dejar basura en disco.
 */
export function validarFirmaComprobante(archivo: Express.Multer.File): void {
  const extension = archivo.filename.slice(
    archivo.filename.lastIndexOf('.'),
  ).toLowerCase();
  const ruta = join(DIR_COMPROBANTES, basename(archivo.filename));
  if (!firmaValida(ruta, extension)) {
    borrarComprobante(archivo.filename);
    throw new BadRequestException(
      'El archivo no parece ser una imagen o PDF válido.',
    );
  }
}

export function borrarComprobante(nombre: string | null | undefined): void {
  if (!nombre) return;
  const seguro = basename(nombre);
  if (seguro !== nombre) return;
  const ruta = join(DIR_COMPROBANTES, seguro);
  try {
    if (existsSync(ruta)) unlinkSync(ruta);
  } catch {
    // No debe impedir la respuesta si el archivo ya no existe.
  }
}

export function resolverComprobante(nombre: string): {
  ruta: string;
  mime: string;
  nombre: string;
} | null {
  if (!nombre || basename(nombre) !== nombre) return null;
  const ruta = join(DIR_COMPROBANTES, nombre);
  if (
    (!ruta.startsWith(`${DIR_COMPROBANTES}${sep}`) &&
      ruta !== DIR_COMPROBANTES) ||
    !existsSync(ruta)
  ) {
    return null;
  }
  const extension = nombre.slice(nombre.lastIndexOf('.')).toLowerCase();
  return {
    ruta,
    mime: MIME_POR_EXTENSION[extension] ?? 'application/octet-stream',
    nombre,
  };
}
