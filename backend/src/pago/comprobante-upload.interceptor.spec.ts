import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'fs';
import { join } from 'path';
import { firstValueFrom, of, throwError } from 'rxjs';
import { DIR_COMPROBANTES } from './comprobante-upload.util';
import { LimpiarComprobanteInterceptor } from './comprobante-upload.interceptor';

function contextoConArchivo(archivo: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ file: archivo }),
    }),
  } as unknown as ExecutionContext;
}

describe('LimpiarComprobanteInterceptor', () => {
  const interceptor = new LimpiarComprobanteInterceptor();
  const creados: string[] = [];

  beforeAll(() => {
    mkdirSync(DIR_COMPROBANTES, { recursive: true });
  });

  afterEach(() => {
    for (const ruta of creados.splice(0)) {
      if (existsSync(ruta)) unlinkSync(ruta);
    }
  });

  function archivoDePrueba(nombre: string): {
    filename: string;
    comprobanteConfirmado: boolean;
  } {
    const ruta = join(DIR_COMPROBANTES, nombre);
    writeFileSync(ruta, 'prueba');
    creados.push(ruta);
    return { filename: nombre, comprobanteConfirmado: false };
  }

  it('elimina el archivo si el pipe o el servicio fallan antes del commit', async () => {
    const archivo = archivoDePrueba(`limpiar-${Date.now()}.pdf`);
    const contexto = contextoConArchivo(archivo);
    const next: CallHandler = {
      handle: () => throwError(() => new Error('validacion fallida')),
    };

    await expect(
      firstValueFrom(interceptor.intercept(contexto, next)),
    ).rejects.toThrow('validacion fallida');
    expect(existsSync(join(DIR_COMPROBANTES, archivo.filename))).toBe(false);
  });

  it('conserva el archivo cuando la transaccion ya fue confirmada', async () => {
    const archivo = archivoDePrueba(`confirmado-${Date.now()}.pdf`);
    archivo.comprobanteConfirmado = true;
    const contexto = contextoConArchivo(archivo);
    const next: CallHandler = {
      handle: () => of({ ok: true }),
    };

    await expect(
      firstValueFrom(interceptor.intercept(contexto, next)),
    ).resolves.toEqual({ ok: true });
    expect(existsSync(join(DIR_COMPROBANTES, archivo.filename))).toBe(true);
  });
});
