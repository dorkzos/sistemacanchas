import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';
import { basename, extname } from 'path';
import { DataSource } from 'typeorm';
import {
  borrarComprobante,
  guardarComprobanteLocal,
  leerComprobanteLocal,
  MIME_POR_EXTENSION,
  resolverComprobante,
  TAMANO_MAX_COMPROBANTE,
  type ArchivoComprobante,
} from './comprobante-upload.util';

export type ArchivoComprobanteLeido = {
  buffer: Buffer;
  mime: string;
  nombre: string;
};

const PREFIJO_SUPABASE = 'sb:';
const PREFIJO_BASE_DATOS = 'db:';

function mensajeError(error: unknown): string {
  return error instanceof Error ? error.message : 'error desconocido';
}

function codigoPostgres(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code?: unknown }).code)
    : undefined;
}

function esNoEncontrado(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const datos = error as {
    status?: unknown;
    statusCode?: unknown;
    message?: unknown;
  };
  return (
    Number(datos.status) === 404 ||
    String(datos.statusCode ?? '') === '404' ||
    /not found|no such (key|object)/i.test(String(datos.message ?? ''))
  );
}

function esYaExistente(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const datos = error as {
    status?: unknown;
    statusCode?: unknown;
    message?: unknown;
  };
  return (
    Number(datos.status) === 409 ||
    /already exists|resource already exists|duplicate/i.test(
      String(datos.message ?? ''),
    )
  );
}

@Injectable()
export class ComprobanteStorageService {
  private readonly logger = new Logger(ComprobanteStorageService.name);
  private readonly bucket: string;
  private readonly client: SupabaseClient | null;
  private bucketVerificado = false;

  constructor(
    config: ConfigService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {
    const url = config.get<string>('SUPABASE_URL')?.trim();
    const secret = config
      .get<string>('SUPABASE_SERVICE_ROLE_KEY')
      ?.trim();
    this.bucket =
      config.get<string>('SUPABASE_COMPROBANTES_BUCKET')?.trim() ||
      'comprobantes-canchas';
    this.client =
      url && secret
        ? createClient(url, secret, {
            auth: { persistSession: false, autoRefreshToken: false },
          })
        : null;
  }

  async guardar(
    reservaId: number,
    archivo: ArchivoComprobante,
  ): Promise<string> {
    const extension = this.extensionSegura(archivo.originalname);
    const contenido = archivo.buffer;
    if (!contenido) {
      throw new BadRequestException(
        'Debe adjuntar el comprobante de pago.',
      );
    }

    if (this.client) {
      try {
        const client = await this.asegurarBucketPrivado();
        const ruta = `reservas/${reservaId}/${randomUUID()}${extension}`;
        const { error } = await client.storage
          .from(this.bucket)
          .upload(ruta, contenido, {
            contentType: MIME_POR_EXTENSION[extension],
            cacheControl: '3600',
            upsert: false,
          });
        if (error) throw error;
        return `${PREFIJO_SUPABASE}${ruta}`;
      } catch (error) {
        this.logger.warn(
          `Supabase Storage no disponible; se usará PostgreSQL como respaldo (${mensajeError(error)}).`,
        );
      }
    }

    if (this.client || process.env.VERCEL) {
      return this.guardarEnBaseDeDatos(extension, contenido);
    }

    try {
      const nombre = `${randomUUID()}${extension}`;
      guardarComprobanteLocal(nombre, contenido);
      return nombre;
    } catch (error) {
      this.logger.warn(
        `No se pudo escribir el comprobante localmente; se usará PostgreSQL como respaldo (${mensajeError(error)}).`,
      );
      return this.guardarEnBaseDeDatos(extension, contenido);
    }
  }

  async leer(referencia: string): Promise<ArchivoComprobanteLeido | null> {
    if (!referencia) return null;
    if (referencia.startsWith(PREFIJO_SUPABASE)) {
      return this.leerDeSupabase(referencia.slice(PREFIJO_SUPABASE.length));
    }
    if (referencia.startsWith(PREFIJO_BASE_DATOS)) {
      return this.leerDeBaseDeDatos(referencia);
    }
    return leerComprobanteLocal(referencia);
  }

  async existe(referencia: string): Promise<boolean> {
    if (!referencia) return false;
    if (referencia.startsWith(PREFIJO_SUPABASE)) {
      const client = this.client;
      if (!client) {
        throw new ServiceUnavailableException(
          'El almacenamiento de comprobantes no está configurado en el servidor.',
        );
      }
      const ruta = referencia.slice(PREFIJO_SUPABASE.length);
      const separador = ruta.lastIndexOf('/');
      const carpeta = separador >= 0 ? ruta.slice(0, separador) : '';
      const nombre = separador >= 0 ? ruta.slice(separador + 1) : ruta;
      const { data, error } = await client.storage
        .from(this.bucket)
        .list(carpeta, { search: nombre, limit: 1 });
      if (error) {
        if (esNoEncontrado(error)) return false;
        this.logger.error(
          `No se pudo comprobar el comprobante ${ruta}: ${error.message}`,
        );
        throw new ServiceUnavailableException(
          'No se pudo comprobar el comprobante de pago.',
        );
      }
      return Boolean(data?.some((item) => item.name === nombre));
    }
    if (referencia.startsWith(PREFIJO_BASE_DATOS)) {
      const oid = this.oidDeReferencia(referencia);
      if (!oid) return false;
      try {
        await this.dataSource.query(
          'SELECT lo_get($1::oid, 0, 1) AS contenido',
          [oid],
        );
        return true;
      } catch (error) {
        if (codigoPostgres(error) === '42704') return false;
        this.logger.error(
          `No se pudo comprobar el comprobante en PostgreSQL (${mensajeError(error)}).`,
        );
        throw new ServiceUnavailableException(
          'No se pudo comprobar el comprobante de pago.',
        );
      }
    }
    return Boolean(resolverComprobante(referencia));
  }

  async borrar(referencia: string | null | undefined): Promise<void> {
    if (!referencia) return;
    try {
      if (referencia.startsWith(PREFIJO_SUPABASE)) {
        if (!this.client) return;
        const ruta = referencia.slice(PREFIJO_SUPABASE.length);
        const { error } = await this.client.storage
          .from(this.bucket)
          .remove([ruta]);
        if (error && !esNoEncontrado(error)) {
          this.logger.warn(
            `No se pudo borrar el comprobante ${ruta}: ${error.message}`,
          );
        }
        return;
      }
      if (referencia.startsWith(PREFIJO_BASE_DATOS)) {
        const oid = this.oidDeReferencia(referencia);
        if (oid) {
          await this.dataSource.query('SELECT lo_unlink($1::oid)', [oid]);
        }
        return;
      }
      borrarComprobante(referencia);
    } catch (error) {
      this.logger.warn(
        `No se pudo limpiar el comprobante almacenado (${mensajeError(error)}).`,
      );
    }
  }

  private extensionSegura(nombre: string): string {
    const extension = extname(nombre ?? '').toLowerCase();
    if (!MIME_POR_EXTENSION[extension]) {
      throw new BadRequestException(
        'Formato no permitido. Sube una imagen JPG, PNG, WebP o un PDF.',
      );
    }
    return extension;
  }

  private async asegurarBucketPrivado(): Promise<SupabaseClient> {
    const client = this.client;
    if (!client) {
      throw new ServiceUnavailableException(
        'El almacenamiento de comprobantes no está configurado en el servidor.',
      );
    }
    if (this.bucketVerificado) return client;

    const { data, error } = await client.storage.getBucket(this.bucket);
    if (error) {
      if (!esNoEncontrado(error)) throw error;
      const { error: errorCreacion } = await client.storage.createBucket(
        this.bucket,
        {
          public: false,
          fileSizeLimit: TAMANO_MAX_COMPROBANTE,
          allowedMimeTypes: [
            'image/jpeg',
            'image/png',
            'image/webp',
            'application/pdf',
          ],
        },
      );
      if (errorCreacion) {
        if (!esYaExistente(errorCreacion)) throw errorCreacion;
        const { data: creado, error: errorConsulta } =
          await client.storage.getBucket(this.bucket);
        if (errorConsulta || creado.public) {
          throw (
            errorConsulta ??
            new Error(`El bucket ${this.bucket} debe ser privado.`)
          );
        }
      }
    } else if (data.public) {
      throw new Error(
        `El bucket ${this.bucket} debe ser privado para guardar comprobantes.`,
      );
    }

    this.bucketVerificado = true;
    return client;
  }

  private async guardarEnBaseDeDatos(
    extension: string,
    contenido: Buffer,
  ): Promise<string> {
    try {
      const filas = (await this.dataSource.query(
        'SELECT lo_from_bytea(0, $1::bytea) AS oid',
        [contenido],
      )) as Array<{ oid?: unknown }>;
      const oid = Number(filas[0]?.oid);
      if (!Number.isSafeInteger(oid) || oid <= 0) {
        throw new Error('PostgreSQL no devolvió un identificador válido.');
      }
      return `${PREFIJO_BASE_DATOS}${oid}${extension}`;
    } catch (error) {
      this.logger.error(
        `No se pudo guardar el comprobante en PostgreSQL (${mensajeError(error)}).`,
      );
      throw new ServiceUnavailableException(
        'No se pudo guardar el comprobante. Intenta nuevamente.',
      );
    }
  }

  private async leerDeSupabase(
    ruta: string,
  ): Promise<ArchivoComprobanteLeido | null> {
    const client = this.client;
    if (!client) {
      throw new ServiceUnavailableException(
        'El almacenamiento de comprobantes no está configurado en el servidor.',
      );
    }
    const { data, error } = await client.storage.from(this.bucket).download(ruta);
    if (error) {
      if (esNoEncontrado(error)) return null;
      this.logger.error(
        `No se pudo descargar el comprobante ${ruta}: ${error.message}`,
      );
      throw new ServiceUnavailableException(
        'No se pudo leer el comprobante de pago.',
      );
    }
    return {
      buffer: Buffer.from(await data.arrayBuffer()),
      mime: this.mimeDeRuta(ruta),
      nombre: basename(ruta),
    };
  }

  private async leerDeBaseDeDatos(
    referencia: string,
  ): Promise<ArchivoComprobanteLeido | null> {
    const oid = this.oidDeReferencia(referencia);
    if (!oid) return null;
    try {
      const filas = (await this.dataSource.query(
        'SELECT lo_get($1::oid) AS contenido',
        [oid],
      )) as Array<{ contenido?: unknown }>;
      const contenido = filas[0]?.contenido;
      if (!contenido) return null;
      return {
        buffer: Buffer.isBuffer(contenido)
          ? contenido
          : Buffer.from(contenido as Uint8Array),
        mime: this.mimeDeRuta(referencia),
        nombre: basename(referencia),
      };
    } catch (error) {
      if (codigoPostgres(error) === '42704') return null;
      this.logger.error(
        `No se pudo leer el comprobante desde PostgreSQL (${mensajeError(error)}).`,
      );
      throw new ServiceUnavailableException(
        'No se pudo leer el comprobante de pago.',
      );
    }
  }

  private oidDeReferencia(referencia: string): number | null {
    const coincidencia = /^db:(\d+)(\.[a-z0-9]+)$/.exec(referencia);
    if (!coincidencia) return null;
    const oid = Number(coincidencia[1]);
    return Number.isSafeInteger(oid) && oid > 0 ? oid : null;
  }

  private mimeDeRuta(ruta: string): string {
    const extension = extname(ruta).toLowerCase();
    return MIME_POR_EXTENSION[extension] ?? 'application/octet-stream';
  }
}
