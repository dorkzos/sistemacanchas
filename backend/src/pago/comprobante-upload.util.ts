import { BadRequestException } from '@nestjs/common';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'fs';
import { memoryStorage } from 'multer';
import { basename, extname, join, resolve, sep } from 'path';

export type ArchivoComprobante = Express.Multer.File;

const carpetaConfigurada =
  process.env.UPLOAD_DIR_COMPROBANTES || process.env.UPLOAD_DIR;

/** Carpeta física de comprobantes para desarrollo local. */
export const DIR_COMPROBANTES = resolve(
  carpetaConfigurada || join(process.cwd(), 'uploads', 'comprobantes'),
);

/**
 * Vercel limita el cuerpo de una función a 4,5 MB. Se deja margen para el
 * formulario multipart y se impone un máximo de 4 MB aunque la variable de
 * entorno configure un valor mayor.
 */
const MAX_PERMITIDO_MB = 4;
const megasConfigurados = Number(process.env.MAX_UPLOAD_MB);
const megas =
  Number.isFinite(megasConfigurados) && megasConfigurados > 0
    ? Math.min(megasConfigurados, MAX_PERMITIDO_MB)
    : MAX_PERMITIDO_MB;
export const TAMANO_MAX_COMPROBANTE = megas * 1024 * 1024;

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
  // Memoria: el almacenamiento definitivo lo decide ComprobanteStorageService.
  // Nunca se escribe en el sistema de archivos de una función serverless.
  storage: memoryStorage(),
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

function firmaValida(contenido: Buffer, extension: string): boolean {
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
 * Verifica que el contenido coincida con la extensión declarada. El archivo
 * vive únicamente en memoria hasta que el servicio confirma la transacción.
 */
export function validarFirmaComprobante(archivo: ArchivoComprobante): void {
  const extension = extname(archivo.originalname ?? '').toLowerCase();
  const contenido = archivo.buffer;
  if (!contenido || !firmaValida(contenido, extension)) {
    throw new BadRequestException(
      'El archivo no parece ser una imagen o PDF válido.',
    );
  }
}

export function guardarComprobanteLocal(
  nombre: string,
  contenido: Buffer,
): void {
  const seguro = basename(nombre);
  if (seguro !== nombre) {
    throw new Error('Nombre de comprobante no válido.');
  }
  mkdirSync(DIR_COMPROBANTES, { recursive: true });
  writeFileSync(join(DIR_COMPROBANTES, seguro), contenido, { mode: 0o600 });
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

export function leerComprobanteLocal(
  nombre: string,
): { buffer: Buffer; mime: string; nombre: string } | null {
  const archivo = resolverComprobante(nombre);
  if (!archivo) return null;
  try {
    return {
      buffer: readFileSync(archivo.ruta),
      mime: archivo.mime,
      nombre: archivo.nombre,
    };
  } catch {
    return null;
  }
}
