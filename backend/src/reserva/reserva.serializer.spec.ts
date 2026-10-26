import { instanceToPlain } from 'class-transformer';
import { Pago } from '../pago/entities/pago.entity';
import { serializarPago } from './reserva.serializer';

function pagoConComprobante(): Pago {
  return Object.assign(new Pago(), {
    id_pago: 9,
    monto: 120,
    metodo: 'TRANSFERENCIA',
    referenciaPago: null,
    estado: 'PENDIENTE',
    comprobanteArchivo: 'archivo-privado.pdf',
    observacion: null,
    fechaPago: new Date('2026-10-25T12:00:00.000Z'),
    updatedAt: new Date('2026-10-25T12:00:00.000Z'),
    verificadoPor: null,
    verificadoEn: null,
    reserva: undefined,
  });
}

describe('Privacidad del comprobante de pago', () => {
  it('excluye el nombre fisico al serializar la entidad heredada', () => {
    const plano = instanceToPlain(pagoConComprobante()) as Record<
      string,
      unknown
    >;

    expect(plano.comprobanteArchivo).toBeUndefined();
    expect(plano.comprobanteDisponible).toBe(true);
    expect(plano.comprobanteUrl).toBe('/api/pagos/9/comprobante-archivo');
  });

  it('el contrato nuevo tampoco revela el nombre fisico', () => {
    const serializado = serializarPago(pagoConComprobante());

    expect(JSON.stringify(serializado)).not.toContain('archivo-privado.pdf');
    expect(serializado.comprobanteDisponible).toBe(true);
    expect(serializado.comprobanteUrl).toBe(
      '/api/pagos/9/comprobante-archivo',
    );
  });
});
