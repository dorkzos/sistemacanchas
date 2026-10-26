import { BadRequestException } from '@nestjs/common';
import { memoryStorage } from 'multer';

export const TAMANO_MAX_IMAGEN = 5 * 1024 * 1024; // 5 MB

export const EXTENSIONES_IMAGEN: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export const opcionesSubidaImagen = {
  storage: memoryStorage(),
  limits: { fileSize: TAMANO_MAX_IMAGEN },
  fileFilter: (
    _req: unknown,
    file: { mimetype: string },
    cb: (error: Error | null, aceptar: boolean) => void,
  ) => {
    if (!EXTENSIONES_IMAGEN[file.mimetype]) {
      return cb(
        new BadRequestException('Formato no permitido. Usa JPG, PNG o WebP.'),
        false,
      );
    }
    cb(null, true);
  },
};
