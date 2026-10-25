import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { DetalleReserva } from '../detalle_reserva/entities/detalle_reserva.entity';
import { NotificacionService } from '../notificacion/notificacion.service';
import { Reserva } from '../reserva/entities/reserva.entity';
import { Comprobante } from './entities/comprobante.entity';
import { Pago } from './entities/pago.entity';
import { PagoAuditoria } from './entities/pago-auditoria.entity';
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
    count: jest.fn().mockResolvedValue(0),
    createQueryBuilder: jest.fn(),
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
        { provide: getRepositoryToken(PagoAuditoria), useValue: repositorio() },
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

  it('lista los tres métodos de pago disponibles', () => {
    expect(service.getMethods()).toEqual([
      PagoMetodo.QR,
      PagoMetodo.TRANSFERENCIA,
      PagoMetodo.TARJETA,
    ]);
  });

  it('calcula el saldo pendiente y la cantidad de reservas desde sus detalles', async () => {
    reservas.find.mockResolvedValue([
      { detalles: [{ subtotal: '70.00' }, { subtotal: '30.50' }] },
      { detalles: [{ subtotal: '19.50' }] },
    ]);

    await expect(service.getBalance(usuarioId)).resolves.toEqual({
      pendingBalance: 120,
      pendingReservations: 2,
    });
  });

  it('devuelve saldo cero cuando el usuario no tiene reservas pendientes', async () => {
    reservas.find.mockResolvedValue([]);

    await expect(service.getBalance(usuarioId)).resolves.toEqual({
      pendingBalance: 0,
      pendingReservations: 0,
    });
  });

  it('devuelve el historial vacío del usuario con su paginación', async () => {
    const consulta = constructorConsulta([], 0);
    pagos.createQueryBuilder.mockReturnValue(consulta);

    await expect(service.getHistory(usuarioId, { pagina: 1, limite: 10 })).resolves.toEqual({
      items: [],
      total: 0,
      pagina: 1,
      limite: 10,
      totalPaginas: 1,
    });
    expect(consulta.andWhere).toHaveBeenCalledWith('usuario.id = :usuarioId', { usuarioId });
  });

  it('filtra el historial del usuario por fecha y estado', async () => {
    const items = [{ id_pago: 3, estado: PagoEstado.APROBADO }];
    const consulta = constructorConsulta(items, 1);
    pagos.createQueryBuilder.mockReturnValue(consulta);

    const resultado = await service.getHistory(usuarioId, {
      desde: '2026-09-01',
      hasta: '2026-09-30',
      estado: PagoEstado.APROBADO,
      pagina: 2,
      limite: 5,
    });

    expect(resultado.items).toEqual(items);
    expect(consulta.andWhere).toHaveBeenCalledWith('pago.fechaPago >= :desde', expect.objectContaining({ desde: expect.any(Date) }));
    expect(consulta.andWhere).toHaveBeenCalledWith('pago.fechaPago <= :hasta', expect.objectContaining({ hasta: expect.any(Date) }));
    expect(consulta.andWhere).toHaveBeenCalledWith('pago.estado = :estado', { estado: PagoEstado.APROBADO });
    expect(consulta.skip).toHaveBeenCalledWith(5);
    expect(consulta.take).toHaveBeenCalledWith(5);
  });

  it('filtra por método y aplica el orden solicitado', async () => {
    const consulta = constructorConsulta([], 0);
    pagos.createQueryBuilder.mockReturnValue(consulta);

    await service.getHistory(usuarioId, {
      metodo: PagoMetodo.TARJETA,
      ordenarPor: 'monto',
      direccion: 'ASC',
      pagina: 1,
      limite: 10,
    });

    expect(consulta.andWhere).toHaveBeenCalledWith('pago.metodo = :metodo', { metodo: PagoMetodo.TARJETA });
    expect(consulta.orderBy).toHaveBeenCalledWith('pago.monto', 'ASC');
  });

  it('devuelve el mismo pago cuando se repite una clave de idempotencia', async () => {
    const existente = { id_pago: 21, reserva: { id_reserva: 1 }, estado: PagoEstado.APROBADO };
    pagos.findOne.mockResolvedValue(existente);

    await expect(service.create(
      { id_reserva: 1, metodo: PagoMetodo.QR },
      usuarioId,
      '12345678-1234-4123-8123-123456789012',
    )).resolves.toBe(existente);
    expect(gateway.processPayment).not.toHaveBeenCalled();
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
    expect(manager.findOne).toHaveBeenNthCalledWith(1, Pago, {
      where: { id_pago: 7 },
      lock: { mode: 'pessimistic_write' },
    });
    expect(manager.findOne).toHaveBeenNthCalledWith(2, Pago, {
      where: { id_pago: 7 },
      relations: { reserva: true },
    });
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

function constructorConsulta(items: object[], total: number) {
  const consulta = {
    leftJoinAndSelect: jest.fn(),
    andWhere: jest.fn(),
    orderBy: jest.fn(),
    skip: jest.fn(),
    take: jest.fn(),
    getManyAndCount: jest.fn().mockResolvedValue([items, total]),
  };
  consulta.leftJoinAndSelect.mockReturnValue(consulta);
  consulta.andWhere.mockReturnValue(consulta);
  consulta.orderBy.mockReturnValue(consulta);
  consulta.skip.mockReturnValue(consulta);
  consulta.take.mockReturnValue(consulta);
  return consulta;
}
