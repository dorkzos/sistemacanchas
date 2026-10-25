import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Cancha, EstadoCancha } from '../cancha/cancha.entity';
import { DetalleReserva } from '../detalle_reserva/entities/detalle_reserva.entity';
import { DisponibilidadService } from '../disponibilidad/disponibilidad.service';
import { NotificacionService } from '../notificacion/notificacion.service';
import { ReservaService } from './reserva.service';
import { Reserva } from './entities/reserva.entity';
import { ConstanciaReserva } from './entities/constancia-reserva.entity';
import { CreateReservaDto } from './dto/create-reserva.dto';

const FECHA_FUTURA = '2099-12-31';

function repositorio() {
  return {
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn((value: unknown) => value),
    save: jest.fn((value: unknown) => Promise.resolve(value)),
    createQueryBuilder: jest.fn(),
  };
}

describe('ReservaService', () => {
  let service: ReservaService;
  let reservaRepository: ReturnType<typeof repositorio>;
  let detalleRepository: ReturnType<typeof repositorio>;
  let canchaRepository: ReturnType<typeof repositorio>;
  let constanciaRepository: ReturnType<typeof repositorio>;
  let disponibilidadService: { horariosDeCancha: jest.Mock };
  let notificaciones: { create: jest.Mock };
  let dataSource: { transaction: jest.Mock };
  let manager: { getRepository: jest.Mock };
  let conflictCount: number;
  let courtRows: Cancha[];
  let transactionEvents: string[];
  let lockQueryBuilder: {
    whereInIds: jest.Mock;
    orderBy: jest.Mock;
    setLock: jest.Mock;
    getMany: jest.Mock;
  };
  let conflictQueryBuilder: {
    innerJoin: jest.Mock;
    where: jest.Mock;
    andWhere: jest.Mock;
    getCount: jest.Mock;
  };

  beforeEach(async () => {
    conflictCount = 0;
    courtRows = [];
    transactionEvents = [];

    conflictQueryBuilder = {
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getCount: jest.fn(() => {
        transactionEvents.push('conflicts:checked');
        return Promise.resolve(conflictCount);
      }),
    };
    lockQueryBuilder = {
      whereInIds: jest.fn((ids: number[]) => {
        transactionEvents.push(`lock:ids:${ids.join(',')}`);
        return lockQueryBuilder;
      }),
      orderBy: jest.fn((column: string, direction: string) => {
        transactionEvents.push(`lock:order:${column}:${direction}`);
        return lockQueryBuilder;
      }),
      setLock: jest.fn((mode: string) => {
        transactionEvents.push(`lock:mode:${mode}`);
        return lockQueryBuilder;
      }),
      getMany: jest.fn(() => {
        transactionEvents.push('lock:acquired');
        return Promise.resolve(courtRows);
      }),
    };

    reservaRepository = repositorio();
    reservaRepository.save.mockImplementation((data: Record<string, unknown>) => {
      transactionEvents.push('reservation:saved');
      return Promise.resolve({ ...data, id_reserva: 1 });
    });
    detalleRepository = repositorio();
    detalleRepository.createQueryBuilder.mockImplementation(
      () => conflictQueryBuilder,
    );
    detalleRepository.save.mockImplementation((data: unknown[]) => {
      transactionEvents.push('details:saved');
      return Promise.resolve(data);
    });
    canchaRepository = repositorio();
    canchaRepository.find.mockImplementation(async () => courtRows);
    constanciaRepository = repositorio();

    disponibilidadService = {
      horariosDeCancha: jest.fn().mockResolvedValue([]),
    };
    notificaciones = { create: jest.fn().mockResolvedValue({}) };

    manager = {
      getRepository: jest.fn((entity: unknown) => {
        if (entity === Cancha) {
          return { createQueryBuilder: jest.fn(() => lockQueryBuilder) };
        }
        if (entity === DetalleReserva) return detalleRepository;
        if (entity === Reserva) return reservaRepository;
        throw new Error(`Repositorio inesperado: ${String(entity)}`);
      }),
    };
    dataSource = {
      transaction: jest.fn(async (callback: (valor: unknown) => Promise<unknown>) => {
        transactionEvents.push('transaction:started');
        return callback(manager);
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReservaService,
        { provide: getRepositoryToken(Reserva), useValue: reservaRepository },
        { provide: getRepositoryToken(DetalleReserva), useValue: detalleRepository },
        { provide: getRepositoryToken(Cancha), useValue: canchaRepository },
        {
          provide: getRepositoryToken(ConstanciaReserva),
          useValue: constanciaRepository,
        },
        { provide: DataSource, useValue: dataSource },
        { provide: DisponibilidadService, useValue: disponibilidadService },
        { provide: NotificacionService, useValue: notificaciones },
      ],
    }).compile();

    service = module.get<ReservaService>(ReservaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  const dto = (horaInicio = '08:00', horaFin = '09:00'): CreateReservaDto => ({
    id_usuario: '33333333-3333-4333-8333-333333333333',
    fecha_reserva: `${FECHA_FUTURA}T12:00:00.000Z`,
    detalles: [{ codCancha: 7, hora_inicio: horaInicio, hora_fin: horaFin }],
  });

  const cancha = (
    estado = EstadoCancha.DISPONIBLE,
    codCancha = 7,
    precioHora = 120,
  ): Cancha =>
    ({
      codCancha,
      nombreCancha: `Cancha ${codCancha}`,
      precioHora,
      estado,
      tipoCancha: 'FUTBOL',
      tipoSuelo: 'SINTETICO',
    }) as Cancha;

  it('rechaza una cancha que no está disponible antes de consultar horarios', async () => {
    courtRows = [cancha(EstadoCancha.MANTENIMIENTO)];

    await expect(service.crearReserva(dto())).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(reservaRepository.save).not.toHaveBeenCalled();
    expect(dataSource.transaction).not.toHaveBeenCalled();
    expect(disponibilidadService.horariosDeCancha).not.toHaveBeenCalled();
  });

  it('rechaza una cancha inexistente sin abrir una transacción', async () => {
    courtRows = [];

    await expect(service.crearReserva(dto())).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('rechaza un rango fuera de la atención configurada', async () => {
    courtRows = [cancha()];
    disponibilidadService.horariosDeCancha.mockResolvedValue([
      {
        codHorario: 1,
        horaInicio: '08:00:00',
        horaFinal: '10:00:00',
        diaSemana: null,
        activo: true,
      },
    ]);

    await expect(service.crearReserva(dto('08:00', '11:00'))).rejects.toThrow(
      'fuera de la atención',
    );
    expect(reservaRepository.save).not.toHaveBeenCalled();
  });

  it('rechaza reservas fuera del horario comercial de 08:00 a 20:00', async () => {
    await expect(service.crearReserva(dto('07:00', '08:00'))).rejects.toThrow(
      'entre las 08:00 y las 20:00',
    );
    await expect(service.crearReserva(dto('19:00', '21:00'))).rejects.toThrow(
      'entre las 08:00 y las 20:00',
    );
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('rechaza reservas de más de 4 horas', async () => {
    await expect(service.crearReserva(dto('08:00', '13:00'))).rejects.toThrow(
      'no puede superar las 4 horas',
    );
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('permite una reserva de exactamente 4 horas', async () => {
    courtRows = [cancha()];
    disponibilidadService.horariosDeCancha.mockResolvedValue([
      {
        codHorario: 1,
        horaInicio: '08:00:00',
        horaFinal: '22:00:00',
        diaSemana: null,
        activo: true,
      },
    ]);

    await service.crearReserva(dto('16:00', '20:00'));

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(reservaRepository.save).toHaveBeenCalledTimes(1);
  });

  it('respeta el día de la semana configurado', async () => {
    courtRows = [cancha()];
    disponibilidadService.horariosDeCancha.mockResolvedValue([
      {
        codHorario: 1,
        horaInicio: '08:00:00',
        horaFinal: '18:00:00',
        diaSemana: 1,
        activo: true,
      },
    ]);

    // 2099-12-31 es jueves (ISO 4); el horario solo aplica los lunes.
    await expect(service.crearReserva(dto('09:00', '10:00'))).rejects.toThrow(
      'no atiende el jueves',
    );
  });

  it('acepta la franja configurada aunque la base de datos devuelva segundos', async () => {
    courtRows = [cancha()];
    disponibilidadService.horariosDeCancha.mockResolvedValue([
      {
        codHorario: 1,
        horaInicio: '08:00:00',
        horaFinal: '22:00:00',
        diaSemana: null,
        activo: true,
      },
    ]);

    await service.crearReserva(dto('08:00', '10:00'));

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(reservaRepository.save).toHaveBeenCalledTimes(1);
  });

  it('calcula el total con la duración real y genera un código público', async () => {
    courtRows = [cancha(EstadoCancha.DISPONIBLE, 7, 120)];

    await service.crearReserva(dto('08:00', '10:00'));

    const guardada = reservaRepository.save.mock.calls[0][0] as Reserva;
    expect(guardada).toMatchObject({
      fecha: FECHA_FUTURA,
      estado: 'PENDIENTE_PAGO',
      total: 240,
    });
    expect(guardada.codigo).toMatch(/^RES-20991231-[A-F0-9]{6}$/);
    expect(guardada.fecha_reserva).toBe('2099-12-31T12:00:00.000Z');

    const detalle = detalleRepository.create.mock.calls[0][0] as DetalleReserva;
    expect(detalle).toMatchObject({
      hora_inicio: '08:00',
      hora_fin: '10:00',
      duracionMinutos: 120,
      precioHora: 120,
      subtotal: 240,
    });
    expect(notificaciones.create).toHaveBeenCalledWith(
      dto().id_usuario,
      'RESERVA_PENDIENTE_PAGO',
      expect.stringContaining(guardada.codigo),
    );
  });

  it('bloquea las canchas antes de comprobar solapamientos', async () => {
    courtRows = [cancha(EstadoCancha.DISPONIBLE, 3, 100)];

    await service.crearReserva({
      ...dto(),
      detalles: [{ codCancha: 3, hora_inicio: '08:00', hora_fin: '09:00' }],
    });

    expect(transactionEvents.indexOf('lock:acquired')).toBeGreaterThan(-1);
    expect(transactionEvents.indexOf('lock:acquired')).toBeLessThan(
      transactionEvents.indexOf('conflicts:checked'),
    );
    expect(lockQueryBuilder.whereInIds).toHaveBeenCalledWith([3]);
    expect(lockQueryBuilder.orderBy).toHaveBeenCalledWith(
      'cancha.codCancha',
      'ASC',
    );
    expect(lockQueryBuilder.setLock).toHaveBeenCalledWith('pessimistic_write');
  });

  it('rechaza un solapamiento dentro de la transacción bloqueada', async () => {
    courtRows = [cancha()];
    conflictCount = 1;

    await expect(service.crearReserva(dto())).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(reservaRepository.save).not.toHaveBeenCalled();
  });

  it('bloquea varias canchas en orden determinista para el contrato anterior', async () => {
    courtRows = [
      cancha(EstadoCancha.DISPONIBLE, 7, 120),
      cancha(EstadoCancha.DISPONIBLE, 3, 100),
    ];

    await service.crearReserva({
      ...dto(),
      detalles: [
        { codCancha: 7, hora_inicio: '08:00', hora_fin: '09:00' },
        { codCancha: 3, hora_inicio: '10:00', hora_fin: '11:00' },
      ],
    });

    expect(lockQueryBuilder.whereInIds).toHaveBeenCalledWith([3, 7]);
    expect(detalleRepository.save).toHaveBeenCalledTimes(1);
    expect(reservaRepository.save).toHaveBeenCalledTimes(1);
  });

  it('exige horarios configurados para el contrato nuevo del cliente', async () => {
    courtRows = [cancha()];
    disponibilidadService.horariosDeCancha.mockResolvedValue([]);

    await expect(
      service.crearReservaCliente(
        {
          canchaId: 7,
          fecha: FECHA_FUTURA,
          horaInicio: '08:00',
          horaFin: '09:00',
        },
        '33333333-3333-4333-8333-333333333333',
      ),
    ).rejects.toThrow('no tiene horarios de atención configurados');
  });

  it('devuelve el contrato serializado al crear una reserva de cliente', async () => {
    courtRows = [cancha()];
    disponibilidadService.horariosDeCancha.mockResolvedValue([
      {
        codHorario: 1,
        horaInicio: '08:00:00',
        horaFinal: '22:00:00',
        diaSemana: null,
        activo: true,
      },
    ]);
    const completa = {
      id_reserva: 1,
      codigo: 'RES-20991231-ABCDEF',
      estado: 'PENDIENTE_PAGO',
      fecha: FECHA_FUTURA,
      fecha_reserva: '2099-12-31T12:00:00.000Z',
      fecha_limite_pago: new Date('2099-12-31T13:00:00.000Z'),
      total: '120.00',
      created_at: new Date('2099-12-01T10:00:00.000Z'),
      updated_at: new Date('2099-12-01T10:00:00.000Z'),
      usuario: {
        id: '33333333-3333-4333-8333-333333333333',
        nombres: 'Ana',
        apellido_paterno: 'Pérez',
        apellido_materno: null,
        correo: 'ana@correo.com',
      },
      detalles: [
        {
          id_detalle: 1,
          hora_inicio: '09:00:00',
          hora_fin: '10:00:00',
          duracionMinutos: 60,
          precioHora: '120.00',
          subtotal: '120.00',
          cancha: cancha(),
        },
      ],
      pagos: [],
      constancia: null,
    } as unknown as Reserva;
    reservaRepository.findOne.mockResolvedValue(completa);

    const resultado = await service.crearReservaCliente(
      {
        canchaId: 7,
        fecha: FECHA_FUTURA,
        horaInicio: '09:00',
        horaFin: '10:00',
      },
      '33333333-3333-4333-8333-333333333333',
    );

    expect(resultado).toMatchObject({
      id: 1,
      codigo: 'RES-20991231-ABCDEF',
      estado: 'PENDIENTE_PAGO',
      fecha: FECHA_FUTURA,
      horaInicio: '09:00',
      horaFin: '10:00',
      duracionMinutos: 60,
      total: 120,
      cliente: {
        id: '33333333-3333-4333-8333-333333333333',
        nombre: 'Ana Pérez',
        email: 'ana@correo.com',
      },
      pagoActual: null,
      detalle: null,
    });
    expect(resultado).not.toHaveProperty('password_hash');
    expect(resultado).not.toHaveProperty('usuario');
  });
});
