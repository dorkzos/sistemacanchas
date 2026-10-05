import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { DetalleReserva } from '../detalle_reserva/entities/detalle_reserva.entity';
import { NotificacionService } from '../notificacion/notificacion.service';
import { Reserva } from '../reserva/entities/reserva.entity';
import { Comprobante } from './entities/comprobante.entity';
import { Pago } from './entities/pago.entity';
import { PAYMENT_GATEWAY } from './gateways/payment-gateway.interface';
import { PagoEstado, PagoMetodo } from './pago.enums';
import { PagoService } from './pago.service';

const usuarioId = '11111111-1111-4111-8111-111111111111';

function repositorio() {
  return {
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn((value) => value),
    save: jest.fn((value) => Promise.resolve({ id_pago: 7, ...value })),
    exists: jest.fn(),
    update: jest.fn(),
  };
}

describe('PagoService', () => {
  let service: PagoService;
  let pagos: ReturnType<typeof repositorio>;
  let reservas: ReturnType<typeof repositorio>;
  let detalles: ReturnType<typeof repositorio>;
  let gateway: { processPayment: jest.Mock };
  let notificaciones: { create: jest.Mock };
  let manager: ReturnType<typeof administradorTransaccion>;

  beforeEach(async () => {
    pagos = repositorio();
    reservas = repositorio();
    detalles = repositorio();
    gateway = { processPayment: jest.fn() };
    notificaciones = { create: jest.fn().mockResolvedValue({}) };
    manager = administradorTransaccion();

    const module = await Test.createTestingModule({
      providers: [
        PagoService,
        { provide: getRepositoryToken(Pago), useValue: pagos },
        { provide: getRepositoryToken(Reserva), useValue: reservas },
        { provide: getRepositoryToken(DetalleReserva), useValue: detalles },
        { provide: getRepositoryToken(Comprobante), useValue: repositorio() },
        { provide: getDataSourceToken(), useValue: { transaction: (callback: (m: unknown) => unknown) => callback(manager) } },
        { provide: PAYMENT_GATEWAY, useValue: gateway },
        { provide: NotificacionService, useValue: notificaciones },
      ],
    }).compile();

    service = module.get(PagoService);
    reservas.find.mockResolvedValue([]);
    reservas.findOne.mockResolvedValue(reservaDePrueba());
    pagos.exists.mockResolvedValue(false);
  });

  it('calcula el monto con los detalles del servidor, no con el cliente', async () => {
    gateway.processPayment.mockResolvedValue({ status: PagoEstado.RECHAZADO, reference: 'SIM-REF-1' });
    await service.create({ id_reserva: 1, metodo: PagoMetodo.QR }, usuarioId);

    expect(pagos.create).toHaveBeenCalledWith(expect.objectContaining({ monto: 155 }));
    expect(gateway.processPayment).toHaveBeenCalledWith(expect.objectContaining({ amount: 155 }));
  });

  it('deja la reserva pendiente y no emite comprobante si se rechaza el pago', async () => {
    gateway.processPayment.mockResolvedValue({ status: PagoEstado.RECHAZADO, reference: 'SIM-REF-2' });
    const resultado = await service.create({ id_reserva: 1, metodo: PagoMetodo.QR }, usuarioId);

    expect(resultado.estado).toBe(PagoEstado.RECHAZADO);
    expect(notificaciones.create).toHaveBeenCalledWith(usuarioId, 'PAGO_RECHAZADO', expect.any(String));
    expect(manager.create).not.toHaveBeenCalled();
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('confirma reserva y crea comprobante dentro de la transacción al aprobar', async () => {
    gateway.processPayment.mockResolvedValue({ status: PagoEstado.APROBADO, reference: 'SIM-REF-3' });
    const resultado = await service.create({ id_reserva: 1, metodo: PagoMetodo.QR }, usuarioId);

    expect(resultado.estado).toBe(PagoEstado.APROBADO);
    expect(manager.save).toHaveBeenCalledWith(expect.objectContaining({ estado: 'CONFIRMADA' }));
    expect(manager.create).toHaveBeenCalledWith(Comprobante, expect.objectContaining({ pago: expect.any(Object) }));
    expect(notificaciones.create).toHaveBeenCalledWith(usuarioId, 'PAGO_APROBADO', expect.any(String));
  });

  it('rechaza un pago duplicado y vence una reserva pasada su límite', async () => {
    pagos.exists.mockResolvedValue(true);
    await expect(service.create({ id_reserva: 1, metodo: PagoMetodo.QR }, usuarioId)).rejects.toBeInstanceOf(BadRequestException);

    pagos.exists.mockResolvedValue(false);
    reservas.findOne.mockResolvedValue(reservaDePrueba(new Date(Date.now() - 60_000)));
    await expect(service.create({ id_reserva: 1, metodo: PagoMetodo.QR }, usuarioId)).rejects.toThrow('venció y fue cancelada');
    expect(reservas.update).toHaveBeenCalledWith({ id_reserva: 1 }, { estado: 'CANCELADO' });
  });

  it('persiste el vencimiento y deja el pago en revisión si vence mientras responde la pasarela', async () => {
    gateway.processPayment.mockResolvedValue({ status: PagoEstado.APROBADO, reference: 'SIM-REF-EXP' });
    const vencida = reservaDePrueba(new Date(Date.now() - 1_000));
    manager = administradorTransaccion(vencida);

    await expect(service.create({ id_reserva: 1, metodo: PagoMetodo.QR }, usuarioId))
      .rejects.toThrow('venció antes de confirmarse');

    expect(manager.save).toHaveBeenCalledWith(expect.objectContaining({ estado: 'CANCELADO' }));
    expect(manager.save).toHaveBeenCalledWith(expect.objectContaining({ estado: PagoEstado.ERROR, referenciaPago: 'SIM-REF-EXP' }));
  });
});

function reservaDePrueba(limite = new Date(Date.now() + 60_000)) {
  return {
    id_reserva: 1,
    estado: 'PENDIENTE',
    fecha_limite_pago: limite,
    usuario: { id: usuarioId },
    detalles: [{ subtotal: '120.00' }, { subtotal: '35.00' }],
  };
}

function administradorTransaccion(reserva = reservaDePrueba()) {
  const pago = { id_pago: 7, reserva: { id_reserva: 1 }, monto: 155, estado: PagoEstado.PENDIENTE };
  return {
    findOne: jest.fn(async (entity: unknown, options: { where?: { id_pago?: number; estado?: string } }) => {
      if (entity === Pago && options.where?.estado === PagoEstado.APROBADO) return null;
      return entity === Pago ? pago : reserva;
    }),
    save: jest.fn(async (entity: { estado?: string }) => entity),
    create: jest.fn((_entity: unknown, values: object) => values),
    findOneOrFail: jest.fn(async () => ({ ...pago, estado: PagoEstado.APROBADO, comprobante: { codigoUnico: 'CMP-TEST' } })),
  };
}
