import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { ComprobanteStorageService } from './comprobante-storage.service';

describe('ComprobanteStorageService', () => {
  const config = {
    get: jest.fn().mockReturnValue(undefined),
  } as unknown as ConfigService;
  let service: ComprobanteStorageService;
  const envOriginal = process.env.VERCEL;

  beforeEach(() => {
    process.env.VERCEL = '1';
    const dataSource = {
      query: jest.fn(async (sql: string, _parametros: unknown[]) => {
        if (sql.includes('lo_from_bytea')) return [{ oid: '42' }];
        if (sql.includes('lo_get')) return [{ contenido: Buffer.from([1, 2, 3]) }];
        if (sql.includes('lo_unlink')) return [{ lo_unlink: 1 }];
        return [];
      }),
    } as unknown as DataSource;
    service = new ComprobanteStorageService(config, dataSource);
  });

  afterAll(() => {
    if (envOriginal === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = envOriginal;
  });

  it('usa PostgreSQL como respaldo cuando no hay Supabase en Vercel', async () => {
    const archivo = {
      originalname: 'comprobante.pdf',
      mimetype: 'application/pdf',
      buffer: Buffer.from('%PDF-1.7\n'),
    } as Express.Multer.File;

    await expect(service.guardar(9, archivo)).resolves.toBe('db:42.pdf');
  });

  it('lee el comprobante almacenado en PostgreSQL', async () => {
    await expect(service.leer('db:42.pdf')).resolves.toEqual({
      buffer: Buffer.from([1, 2, 3]),
      mime: 'application/pdf',
      nombre: 'db:42.pdf',
    });
  });

  it('comprueba y elimina un comprobante de PostgreSQL', async () => {
    await expect(service.existe('db:42.pdf')).resolves.toBe(true);
    await expect(service.borrar('db:42.pdf')).resolves.toBeUndefined();
  });

  it('ignora referencias de base de datos inválidas', async () => {
    await expect(service.leer('db:no-es-un-oid.pdf')).resolves.toBeNull();
    await expect(service.existe('db:no-es-un-oid.pdf')).resolves.toBe(false);
  });
});
