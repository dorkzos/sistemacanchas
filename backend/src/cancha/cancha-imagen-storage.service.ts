import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';
import { EXTENSIONES_IMAGEN } from './cancha-imagen.util';

@Injectable()
export class CanchaImagenStorageService {
  private readonly logger = new Logger(CanchaImagenStorageService.name);
  private readonly bucket: string;
  private readonly client: SupabaseClient | null;

  constructor(private readonly config: ConfigService) {
    const url = this.config.get<string>('SUPABASE_URL')?.trim();
    const secret = this.config
      .get<string>('SUPABASE_SERVICE_ROLE_KEY')
      ?.trim();
    this.bucket =
      this.config.get<string>('SUPABASE_STORAGE_BUCKET')?.trim() || 'canchas';
    this.client =
      url && secret
        ? createClient(url, secret, {
            auth: { persistSession: false, autoRefreshToken: false },
          })
        : null;
  }

  async subir(
    codCancha: number,
    archivo: Express.Multer.File,
  ): Promise<string> {
    const client = this.getClient();
    const extension = EXTENSIONES_IMAGEN[archivo.mimetype];
    const ruta = `${codCancha}/${randomUUID()}${extension}`;
    const { error } = await client.storage.from(this.bucket).upload(
      ruta,
      archivo.buffer,
      {
        contentType: archivo.mimetype,
        cacheControl: '31536000',
        upsert: false,
      },
    );

    if (error) {
      this.logger.error(`No se pudo subir ${ruta}: ${error.message}`);
      throw new ServiceUnavailableException(
        'No se pudo guardar la imagen de la cancha.',
      );
    }

    return client.storage.from(this.bucket).getPublicUrl(ruta).data.publicUrl;
  }

  async borrarPorUrl(imagenUrl?: string | null): Promise<void> {
    if (!imagenUrl || !this.client) return;
    const marcador = `/storage/v1/object/public/${this.bucket}/`;
    const indice = imagenUrl.indexOf(marcador);
    if (indice < 0) return;

    const ruta = decodeURIComponent(
      imagenUrl.slice(indice + marcador.length).split('?')[0],
    );
    if (!ruta) return;

    const { error } = await this.client.storage.from(this.bucket).remove([ruta]);
    if (error) {
      this.logger.warn(`No se pudo borrar ${ruta}: ${error.message}`);
    }
  }

  private getClient(): SupabaseClient {
    if (!this.client) {
      throw new ServiceUnavailableException(
        'Supabase Storage no está configurado en el servidor.',
      );
    }
    return this.client;
  }
}
