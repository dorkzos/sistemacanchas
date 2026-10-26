import { ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { ConstanciaReserva } from '../reserva/entities/constancia-reserva.entity';
import { EstadoReserva } from '../reserva/reserva.constants';
import { NotificacionService } from '../notificacion/notificacion.service';
import { Reserva } from '../reserva/entities/reserva.entity';
import { ComprobanteStorageService } from './comprobante-storage.service';
import { Comprobante } from './entities/comprobante.entity';
import { Pago } from './entities/pago.entity';
import { PagoAuditoria } from './entities/pago-auditoria.entity';
import { PAYMENT_GATEWAY } from './gateways/payment-gateway.interface';
import { PagoEstado, PagoMetodo } from './pago.enums';
import { PagoService } from './pago.service';

const usuarioId = '11111111-1111-4111-8111-111111111111';
const revisorId = '22222222-2222-4222-8222-222222222222';
const FECHA_FUTURA = '2099-12-31';

function repositorio() {
  return {
    find: jest.fn(),
    findOne: jest.fn(),
    findOneOrFail: jest.fn(),
    create: jest.fn((value: unknown) => value),
    save: jest.fn((value: unknown) => Promise.resolve(value)),
    exists: jest.fn(),
    update: jest.fn(),
    createQueryBuilder: jest.fn(),
  };
}

function reservaDePrueba(
  estado: string = EstadoReserva.PENDIENTE_PAGO,
  limite: Date | null = new Date(Date.now() + 15 * 60_000),
): Reserva {
  return {
    id_reserva: 1,
    codigo: 'RES-20991231-ABCDEF',
    estado,
    fecha: FECHA_FUTURA,
    fecha_reserva: '2099-12-31T12:00:00.000Z',
    fecha_limite_pago: limite,
    total: '155.00',
    created_at: new Date('2099-12-01T10:00:00.000Z'),
    updated_at: new Date('2099-12-01T10:00:00.000Z'),
    usuario: {
      id: usuarioId,
      nombres: 'Ana',
      apellido_paterno: 'Pérez',
      apellido_materno: null,
      correo: 'ana@correo.com',
    },
    detalles: [
      {
        id_detalle: 1,
        hora_inicio: '08:00:00',
        hora_fin: '10:00:00',
        duracionMinutos: 120,
        precioHora: '77.50',
        subtotal: '155.00',
        cancha: {
          codCancha: 7,
          nombreCancha: 'Cancha 7',
          precioHora: '77.50',
        },
      },
    ],
    pagos: [],
    constancia: null,
  } as unknown as Reserva;
}

function pagoDePrueba(overrides: Partial<Pago> = {}): Pago {
  return {
    id_pago: 7,
    monto: '155.00',
    metodo: PagoMetodo.TRANSFERENCIA,
    referenciaPago: null,
    fechaPago: new Date('2099-12-01T10:05:00.000Z'),
    estado: PagoEstado.PENDIENTE,
    comprobanteArchivo: null,
    observacion: null,
    verificadoPor: null,
    verificadoEn: null,
    updatedAt: new Date('2099-12-01T10:05:00.000Z'),
    reserva: reservaDePrueba(),
    ...overrides,
  } as unknown as Pago;
}

function crearManager(opciones: {
  reservaLock?: Reserva;
  reservaCompleta?: Reserva;
  pago?: Pago;
  aprobadoExistente?: Pago | null;
  pendienteExistente?: Pago | null;
  constanciaExistente?: ConstanciaReserva | null;
  comprobanteExistente?: Comprobante | null;
  otrosPendientes?: Pago[];
} = {}) {
  let reservaLock = opciones.reservaLock ?? reservaDePrueba();
  let completa = opciones.reservaCompleta ?? reservaLock;
  let pago = opciones.pago ?? pagoDePrueba();

  const updateBuilder = {
    update: jest.fn().mockReturnThis(),
    set: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    execute: jest.fn().mockResolvedValue({ affected: 1 }),
  };

  const manager = {
    findOne: jest.fn(
      async (entity: unknown, options: Record<string, any> = {}) => {
        if (entity === Reserva) {
          return options.lock ? reservaLock : completa;
        }
        if (entity === Pago) {
          const where = options.where ?? {};
          if (where.estado === PagoEstado.APROBADO) {
            return opciones.aprobadoExistente ?? null;
          }
          if (
            where.estado === PagoEstado.PENDIENTE &&
            where.reserva &&
            options.select
          ) {
            return opciones.pendienteExistente ?? null;
          }
          if (options.relations) {
            return { ...pago, reserva: completa };
          }
          return pago;
        }
        if (entity === ConstanciaReserva) {
          return opciones.constanciaExistente ?? null;
        }
        if (entity === Comprobante) {
          return opciones.comprobanteExistente ?? null;
        }
        return null;
      },
    ),
    find: jest.fn(async (entity: unknown, options: Record<string, any> = {}) => {
      if (
        entity === Pago &&
        options.where?.estado === PagoEstado.PENDIENTE
      ) {
        return opciones.otrosPendientes ?? [];
      }
      return [];
    }),
    create: jest.fn((entity: unknown, values: Record<string, unknown>) => {
      if (entity === Pago) return { id_pago: 7, ...values };
      if (entity === Comprobante) return { id_comprobante: 1, ...values };
      if (entity === ConstanciaReserva) return { id: 1, ...values };
      return values;
    }),
    save: jest.fn(async (entity: Record<string, any>) => {
      if (entity?.id_pago != null) {
        pago = { ...pago, ...entity };
      }
      if (entity?.id_reserva != null) {
        completa = { ...completa, ...entity };
        if (reservaLock.id_reserva === entity.id_reserva) {
          reservaLock = { ...reservaLock, ...entity };
        }
      }
      return entity;
    }),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
    getRepository: jest.fn((entity: unknown) => {
      if (entity === Pago) {
        return {
          findOne: jest.fn(async () => ({ ...pago, reserva: completa })),
        };
      }
      return { findOne: jest.fn(async () => null) };
    }),
    createQueryBuilder: jest.fn(() => updateBuilder),
  };

  return { manager, updateBuilder };
}

describe('PagoService', () => {
  let service: PagoService;
  let pagos: ReturnType<typeof repositorio>;
  let reservas: ReturnType<typeof repositorio>;
  let gateway: { processPayment: jest.Mock };
  let notificaciones: { create: jest.Mock };
  let comprobanteStorage: {
    guardar: jest.Mock;
    leer: jest.Mock;
    existe: jest.Mock;
    borrar: jest.Mock;
  };
  let manager: ReturnType<typeof crearManager>['manager'];
  let dataSource: { transaction: jest.Mock };

  beforeEach(async () => {
    pagos = repositorio();
    pagos.save.mockImplementation(async (value: Record<string, any>) => ({
      id_pago: 7,
      ...value,
    }));
    reservas = repositorio();
    gateway = { processPayment: jest.fn() };
    notificaciones = { create: jest.fn().mockResolvedValue({}) };
    comprobanteStorage = {
      guardar: jest.fn().mockResolvedValue('db:42.jpg'),
      leer: jest.fn().mockResolvedValue(null),
      existe: jest.fn().mockResolvedValue(true),
      borrar: jest.fn().mockResolvedValue(undefined),
    };
    manager = crearManager().manager;
    dataSource = {
      transaction: jest.fn(async (callback: (valor: unknown) => Promise<unknown>) =>
        callback(manager),
      ),
    };

    const module = await Test.createTestingModule({
      providers: [
        PagoService,
        { provide: getRepositoryToken(Pago), useValue: pagos },
        { provide: getRepositoryToken(PagoAuditoria), useValue: repositorio() },
        { provide: getRepositoryToken(Reserva), useValue: reservas },
        { provide: getDataSourceToken(), useValue: dataSource },
        { provide: PAYMENT_GATEWAY, useValue: gateway },
        { provide: NotificacionService, useValue: notificaciones },
        { provide: ComprobanteStorageService, useValue: comprobanteStorage },
      ],
    }).compile();

    service = module.get(PagoService);
    reservas.find.mockResolvedValue([]);
    reservas.findOne.mockResolvedValue(reservaDePrueba());
    pagos.exists.mockResolvedValue(false);
    pagos.findOne.mockResolvedValue(null);
  });

  it('lista los tres métodos de pago disponibles', () => {
    expect(service.getMethods()).toEqual([
      PagoMetodo.QR,
      PagoMetodo.TRANSFERENCIA,
      PagoMetodo.TARJETA,
    ]);
  });

  it('calcula el saldo pendiente y la cantidad de reservas', async () => {
    reservas.find
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { total: '70.00', detalles: [] },
        { total: '50.50', detalles: [] },
      ]);

    await expect(service.getBalance(usuarioId)).resolves.toEqual({
      pendingBalance: 120.5,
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

    await expect(
      service.getHistory(usuarioId, { pagina: 1, limite: 10 }),
    ).resolves.toEqual({
      items: [],
      total: 0,
      pagina: 1,
      limite: 10,
      totalPaginas: 0,
    });
    expect(consulta.andWhere).toHaveBeenCalledWith('usuario.id = :usuarioId', {
      usuarioId,
    });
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
    expect(consulta.andWhere).toHaveBeenCalledWith(
      'pago.fechaPago >= :desde',
      expect.objectContaining({ desde: expect.any(Date) }),
    );
    expect(consulta.andWhere).toHaveBeenCalledWith(
      'pago.fechaPago <= :hasta',
      expect.objectContaining({ hasta: expect.any(Date) }),
    );
    expect(consulta.andWhere).toHaveBeenCalledWith(
      'pago.estado = :estado',
      { estado: PagoEstado.APROBADO },
    );
    expect(consulta.skip).toHaveBeenCalledWith(5);
    expect(consulta.take).toHaveBeenCalledWith(5);
  });

  it('calcula el monto con el total del servidor, no con el cliente', async () => {
    gateway.processPayment.mockResolvedValue({
      status: PagoEstado.RECHAZADO,
      reference: 'SIM-REF-1',
    });

    await service.create({ id_reserva: 1, metodo: PagoMetodo.QR }, usuarioId);

    expect(pagos.create).toHaveBeenCalledWith(
      expect.objectContaining({ monto: 155, estado: PagoEstado.PENDIENTE }),
    );
    expect(gateway.processPayment).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 155 }),
    );
  });

  it('deja la reserva pendiente y no emite comprobante si se rechaza el pago', async () => {
    gateway.processPayment.mockResolvedValue({
      status: PagoEstado.RECHAZADO,
      reference: 'SIM-REF-2',
    });

    const resultado = await service.create(
      { id_reserva: 1, metodo: PagoMetodo.QR },
      usuarioId,
    );

    expect(resultado.estado).toBe(PagoEstado.RECHAZADO);
    expect(notificaciones.create).toHaveBeenCalledWith(
      usuarioId,
      'PAGO_RECHAZADO',
      expect.any(String),
    );
    expect(manager.create).not.toHaveBeenCalled();
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('rechaza un pago aprobado duplicado y una reserva en estado no pagable', async () => {
    pagos.exists.mockImplementation(
      async (opciones: { where?: { estado?: string } }) =>
        opciones.where?.estado === PagoEstado.APROBADO,
    );

    await expect(
      service.create({ id_reserva: 1, metodo: PagoMetodo.QR }, usuarioId),
    ).rejects.toBeInstanceOf(ConflictException);

    pagos.exists.mockResolvedValue(false);
    reservas.findOne.mockResolvedValue(
      reservaDePrueba(EstadoReserva.ACEPTADO),
    );

    await expect(
      service.create({ id_reserva: 1, metodo: PagoMetodo.QR }, usuarioId),
    ).rejects.toThrow('Solo una reserva pendiente de pago');
  });

  it('cancela la reserva vencida dentro de una transacción antes de iniciar el pago', async () => {
    const vencida = reservaDePrueba(
      EstadoReserva.PENDIENTE_PAGO,
      new Date(Date.now() - 60_000),
    );
    reservas.findOne.mockResolvedValue(vencida);
    const transaccion = crearManager({
      reservaLock: vencida,
      reservaCompleta: vencida,
    });
    manager = transaccion.manager;

    await expect(
      service.create({ id_reserva: 1, metodo: PagoMetodo.QR }, usuarioId),
    ).rejects.toThrow('venció y fue cancelada');

    expect(transaccion.manager.save).toHaveBeenCalledWith(
      expect.objectContaining({
        estado: EstadoReserva.CANCELADO,
        fecha_limite_pago: null,
      }),
    );
    expect(transaccion.updateBuilder.set).toHaveBeenCalledWith(
      expect.objectContaining({ estado: PagoEstado.RECHAZADO }),
    );
    expect(pagos.create).not.toHaveBeenCalled();
  });

  it('confirma la reserva y crea constancia y comprobante al aprobar la pasarela', async () => {
    const completa = reservaDePrueba();
    const pago = pagoDePrueba({ reserva: completa });
    const transaccion = crearManager({
      reservaLock: completa,
      reservaCompleta: completa,
      pago,
    });
    manager = transaccion.manager;
    reservas.findOne.mockResolvedValue(completa);
    pagos.findOne.mockResolvedValue({
      ...pago,
      reserva: { id_reserva: 1 },
    });
    gateway.processPayment.mockResolvedValue({
      status: PagoEstado.APROBADO,
      reference: 'SIM-REF-3',
    });

    const resultado = await service.create(
      { id_reserva: 1, metodo: PagoMetodo.QR },
      usuarioId,
    );

    expect(resultado.estado).toBe(PagoEstado.APROBADO);
    expect(transaccion.manager.save).toHaveBeenCalledWith(
      expect.objectContaining({
        id_pago: 7,
        estado: PagoEstado.APROBADO,
        referenciaPago: 'SIM-REF-3',
      }),
    );
    expect(transaccion.manager.save).toHaveBeenCalledWith(
      expect.objectContaining({
        id_reserva: 1,
        estado: EstadoReserva.ACEPTADO,
      }),
    );
    expect(transaccion.manager.create).toHaveBeenCalledWith(
      ConstanciaReserva,
      expect.objectContaining({
        reserva: expect.objectContaining({ id_reserva: 1 }),
        clienteNombre: 'Ana Pérez',
      }),
    );
    expect(transaccion.manager.create).toHaveBeenCalledWith(
      Comprobante,
      expect.objectContaining({ pago: expect.any(Object) }),
    );
    expect(notificaciones.create).toHaveBeenCalledWith(
      usuarioId,
      'PAGO_APROBADO',
      expect.any(String),
    );
  });

  it('persiste el vencimiento si la reserva expira mientras responde la pasarela', async () => {
    const completa = reservaDePrueba();
    const vencida = reservaDePrueba(
      EstadoReserva.PENDIENTE_PAGO,
      new Date(Date.now() - 1_000),
    );
    const transaccion = crearManager({
      reservaLock: vencida,
      reservaCompleta: vencida,
    });
    manager = transaccion.manager;
    reservas.findOne.mockResolvedValue(completa);
    pagos.findOne.mockResolvedValue({
      id_pago: 7,
      reserva: { id_reserva: 1 },
    });
    gateway.processPayment.mockResolvedValue({
      status: PagoEstado.APROBADO,
      reference: 'SIM-REF-EXP',
    });

    await expect(
      service.create({ id_reserva: 1, metodo: PagoMetodo.QR }, usuarioId),
    ).rejects.toThrow('venció antes de confirmarse');

    expect(transaccion.manager.save).toHaveBeenCalledWith(
      expect.objectContaining({ estado: EstadoReserva.CANCELADO }),
    );
    expect(transaccion.manager.save).toHaveBeenCalledWith(
      expect.objectContaining({
        estado: PagoEstado.ERROR,
        referenciaPago: 'SIM-REF-EXP',
      }),
    );
  });

  it('sube un comprobante, deja la reserva en revisión y no expone el archivo físico', async () => {
    const completa = reservaDePrueba();
    const transaccion = crearManager({
      reservaLock: completa,
      reservaCompleta: completa,
      pago: pagoDePrueba({ estado: PagoEstado.PENDIENTE }),
    });
    manager = transaccion.manager;
    reservas.findOne.mockResolvedValue(completa);

    const archivo = crearArchivoDePrueba('subida-test.jpg', 'jpg');
    const resultado = await service.subirComprobante(
      1,
      { id: usuarioId, rol: 'CLIENTE' },
      archivo,
      '  REF-123  ',
    );

    expect(comprobanteStorage.guardar).toHaveBeenCalledWith(1, archivo);
    expect(transaccion.manager.create).toHaveBeenCalledWith(
      Pago,
      expect.objectContaining({
        monto: 155,
        referenciaPago: 'REF-123',
        comprobanteArchivo: 'db:42.jpg',
        estado: PagoEstado.PENDIENTE,
      }),
    );
    expect(transaccion.manager.update).toHaveBeenCalledWith(
      Reserva,
      { id_reserva: 1 },
      expect.objectContaining({
        estado: EstadoReserva.PENDIENTE,
        fecha_limite_pago: null,
      }),
    );
    expect(resultado.estado).toBe(PagoEstado.PENDIENTE);
    expect(resultado.comprobanteDisponible).toBe(true);
    expect(resultado.comprobanteUrl).toBe('/api/pagos/7/comprobante-archivo');
    expect(resultado).not.toHaveProperty('comprobanteArchivo');
    expect(notificaciones.create).toHaveBeenCalledWith(
      usuarioId,
      'PAGO_EN_REVISION',
      expect.any(String),
    );
  });

  it('aprueba manualmente, registra al verificador y genera la constancia inmutable', async () => {
    const completa = reservaDePrueba(EstadoReserva.PENDIENTE);
    const nombreArchivo = 'db:42.jpg';

    const pago = pagoDePrueba({
      estado: PagoEstado.PENDIENTE,
      comprobanteArchivo: nombreArchivo,
      reserva: completa,
    });
    const transaccion = crearManager({
      reservaLock: completa,
      reservaCompleta: completa,
      pago,
    });
    manager = transaccion.manager;
    pagos.findOne.mockResolvedValue({
      ...pago,
      reserva: completa,
    });

    const resultado = await service.verificarPago(
      7,
      { aprobado: true, observacion: 'Comprobante correcto' },
      { id: revisorId, rol: 'ADMINISTRADOR' },
    );

    expect(comprobanteStorage.existe).toHaveBeenCalledWith(nombreArchivo);
    expect(transaccion.manager.save).toHaveBeenCalledWith(
      expect.objectContaining({
        estado: PagoEstado.APROBADO,
        observacion: 'Comprobante correcto',
        verificadoPor: { id: revisorId },
        verificadoEn: expect.any(Date),
      }),
    );
    expect(transaccion.manager.create).toHaveBeenCalledWith(
      ConstanciaReserva,
      expect.objectContaining({
        reserva: expect.objectContaining({ id_reserva: 1 }),
        clienteNombre: 'Ana Pérez',
      }),
    );
    expect(resultado.estado).toBe(PagoEstado.APROBADO);
    expect(resultado.verificadoPor?.id).toBe(revisorId);
    expect(resultado.comprobanteUrl).toBe('/api/pagos/7/comprobante-archivo');
    expect(resultado).not.toHaveProperty('comprobanteArchivo');
    expect(notificaciones.create).toHaveBeenCalledWith(
      usuarioId,
      'PAGO_APROBADO',
      expect.any(String),
    );
  });

  it('rechaza un pago sin comprobante sin abrir una transacción', async () => {
    const pago = pagoDePrueba({ comprobanteArchivo: null });
    pagos.findOne.mockResolvedValue({ ...pago, reserva: reservaDePrueba() });

    await expect(
      service.verificarPago(
        7,
        { aprobado: false, observacion: 'Ilegible' },
        { id: revisorId, rol: 'EMPLEADO' },
      ),
    ).rejects.toThrow('no tiene un comprobante');

    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('no guarda un comprobante con contenido inválido', async () => {
    const completa = reservaDePrueba();
    reservas.findOne.mockResolvedValue(completa);
    const archivo = crearArchivoDePrueba('invalido.png', 'png');
    archivo.buffer = Buffer.from('no-es-una-imagen');

    await expect(
      service.subirComprobante(
        1,
        { id: usuarioId, rol: 'CLIENTE' },
        archivo,
      ),
    ).rejects.toThrow('no parece ser una imagen o PDF válido');

    expect(comprobanteStorage.guardar).not.toHaveBeenCalled();
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('borra el archivo almacenado si la transacción falla', async () => {
    reservas.findOne.mockResolvedValue(reservaDePrueba());
    dataSource.transaction.mockRejectedValueOnce(new Error('fallo de base'));

    await expect(
      service.subirComprobante(
        1,
        { id: usuarioId, rol: 'CLIENTE' },
        crearArchivoDePrueba('reintento.jpg', 'jpg'),
      ),
    ).rejects.toThrow('fallo de base');

    expect(comprobanteStorage.borrar).toHaveBeenCalledWith('db:42.jpg');
  });

  it('entrega el comprobante autorizado como contenido binario', async () => {
    const contenido = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d]);
    comprobanteStorage.leer.mockResolvedValue({
      buffer: contenido,
      mime: 'application/pdf',
      nombre: 'comprobante-42.pdf',
    });
    pagos.findOne.mockResolvedValue({
      ...pagoDePrueba({ comprobanteArchivo: 'db:42.pdf' }),
      reserva: { usuario: { id: usuarioId } },
    });

    const archivo = await service.obtenerArchivoComprobante(7, {
      id: usuarioId,
      rol: 'CLIENTE',
    });

    expect(archivo).toEqual({
      buffer: contenido,
      mime: 'application/pdf',
      nombre: 'comprobante-42.pdf',
    });
  });
});

function crearArchivoDePrueba(
  nombre: string,
  extension: 'jpg' | 'png' | 'pdf',
): Express.Multer.File {
  const contenido =
    extension === 'jpg'
      ? Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46])
      : extension === 'png'
        ? Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
        : Buffer.from('%PDF-1.7\n');

  return {
    fieldname: 'comprobante',
    originalname: nombre,
    encoding: '7bit',
    mimetype:
      extension === 'jpg'
        ? 'image/jpeg'
        : extension === 'png'
          ? 'image/png'
          : 'application/pdf',
    size: contenido.length,
    destination: '',
    filename: nombre,
    path: '',
    buffer: contenido,
  } as Express.Multer.File;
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
