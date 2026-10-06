import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ReservaService } from './reserva.service';
import { Reserva } from './entities/reserva.entity';
import { DetalleReserva } from '../detalle_reserva/entities/detalle_reserva.entity';
import { Cancha, EstadoCancha } from '../cancha/cancha.entity';
import { DisponibilidadService } from '../disponibilidad/disponibilidad.service';
import { NotificacionService } from '../notificacion/notificacion.service';
import { BadRequestException } from '@nestjs/common';
import { CreateReservaDto } from './dto/create-reserva.dto';

describe('ReservaService', () => {
  let service: ReservaService;
  let reservaRepository: { create: jest.Mock; save: jest.Mock; manager: { transaction: jest.Mock } };
  let detalleRepository: { create: jest.Mock; save: jest.Mock; createQueryBuilder: jest.Mock };
  let canchaRepository: { find: jest.Mock };
  let disponibilidadService: { horariosDeCancha: jest.Mock };
  let notificaciones: { create: jest.Mock };
  let conflictCount: number;
  let courtRows: Cancha[];
  let transactionEvents: string[];
  let lockQueryBuilder: {
    whereInIds: jest.Mock;
    orderBy: jest.Mock;
    setLock: jest.Mock;
    getMany: jest.Mock;
  };

  beforeEach(async () => {
    conflictCount = 0;
    courtRows = [];
    transactionEvents = [];
    const queryBuilder = {
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getCount: jest.fn(() => {
        transactionEvents.push('conflicts:checked');
        return Promise.resolve(conflictCount);
      }),
    };
    lockQueryBuilder = {
      whereInIds: jest.fn((ids) => {
        transactionEvents.push(`lock:ids:${ids.join(',')}`);
        return lockQueryBuilder;
      }),
      orderBy: jest.fn((column, direction) => {
        transactionEvents.push(`lock:order:${column}:${direction}`);
        return lockQueryBuilder;
      }),
      setLock: jest.fn((mode) => {
        transactionEvents.push(`lock:mode:${mode}`);
        return lockQueryBuilder;
      }),
      getMany: jest.fn(() => {
        transactionEvents.push('lock:acquired');
        return Promise.resolve(courtRows);
      }),
    };
    reservaRepository = {
      create: jest.fn((data) => data),
      save: jest.fn((data) => {
        transactionEvents.push('reservation:saved');
        return Promise.resolve({ ...data, id_reserva: 1 });
      }),
      manager: {
        transaction: jest.fn(async (callback) => {
          transactionEvents.push('transaction:started');
          return callback(transactionManager);
        }),
      },
    };
    detalleRepository = {
      create: jest.fn((data) => data),
      save: jest.fn((data) => {
        transactionEvents.push('details:saved');
        return Promise.resolve(data);
      }),
      createQueryBuilder: jest.fn(() => queryBuilder),
    };
    canchaRepository = { find: jest.fn(async () => courtRows) };
    disponibilidadService = { horariosDeCancha: jest.fn().mockResolvedValue([]) };
    notificaciones = { create: jest.fn().mockResolvedValue({}) };
    const transactionManager = {
      getRepository: jest.fn((entity) => {
        if (entity === Cancha) return { createQueryBuilder: jest.fn(() => lockQueryBuilder) };
        if (entity === DetalleReserva) return detalleRepository;
        if (entity === Reserva) return reservaRepository;
        throw new Error(`Unexpected repository ${entity}`);
      }),
    };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReservaService,
        { provide: getRepositoryToken(Reserva), useValue: reservaRepository },
        { provide: getRepositoryToken(DetalleReserva), useValue: detalleRepository },
        { provide: getRepositoryToken(Cancha), useValue: canchaRepository },
        { provide: DisponibilidadService, useValue: disponibilidadService },
        { provide: NotificacionService, useValue: notificaciones },
      ],
    }).compile();

    service = module.get<ReservaService>(ReservaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  const dto = (hora_inicio = '08:00', hora_fin = '09:00'): CreateReservaDto => ({
    id_usuario: '33333333-3333-4333-8333-333333333333',
    fecha_reserva: '2026-10-05T00:00:00.000Z',
    detalles: [{ codCancha: 7, hora_inicio, hora_fin }],
  });

  const cancha = (estado = EstadoCancha.DISPONIBLE, codCancha = 7): Cancha => ({
    codCancha,
    nombreCancha: 'Cancha demo',
    precioHora: 120,
    estado,
  } as Cancha);

  it('rechaza una cancha que no está disponible', async () => {
    courtRows = [cancha(EstadoCancha.MANTENIMIENTO)];

    await expect(service.crearReserva(dto())).rejects.toBeInstanceOf(BadRequestException);
    expect(reservaRepository.save).not.toHaveBeenCalled();
    expect(reservaRepository.manager.transaction).not.toHaveBeenCalled();
    expect(disponibilidadService.horariosDeCancha).not.toHaveBeenCalled();
  });

  it('requiere una franja exactamente configurada cuando la cancha tiene horarios', async () => {
    courtRows = [cancha()];
    disponibilidadService.horariosDeCancha.mockResolvedValue([
      { codHorario: 1, horaInicio: '08:00:00', horaFinal: '09:00:00' },
    ]);

    await expect(service.crearReserva(dto('08:00', '10:00'))).rejects.toThrow(
      'no está configurado para la cancha 7',
    );
    expect(reservaRepository.save).not.toHaveBeenCalled();
  });

  it('acepta la franja configurada aunque la base de datos devuelva segundos', async () => {
    courtRows = [cancha()];
    disponibilidadService.horariosDeCancha.mockResolvedValue([
      { codHorario: 1, horaInicio: '08:00:00', horaFinal: '09:00:00' },
    ]);

    await service.crearReserva(dto('08:00', '09:00'));

    expect(reservaRepository.save).toHaveBeenCalledWith(expect.objectContaining({
      detalles: [expect.objectContaining({ hora_inicio: '08:00', hora_fin: '09:00' })],
    }));
  });

  it('permite compatibilidad con canchas sin horarios configurados y conserva el precio de una hora', async () => {
    courtRows = [cancha()];
    disponibilidadService.horariosDeCancha.mockResolvedValue([]);

    const result = await service.crearReserva(dto('08:00', '10:00'));

    expect(result.id_reserva).toBe(1);
    expect(notificaciones.create).toHaveBeenCalledWith(
      '33333333-3333-4333-8333-333333333333',
      'RESERVA_PENDIENTE_PAGO',
      expect.stringContaining('1'),
    );
    expect(reservaRepository.save).toHaveBeenCalledWith(expect.objectContaining({
      detalles: [expect.objectContaining({ subtotal: 120 })],
    }));
    expect(detalleRepository.save).toHaveBeenCalledWith([
      expect.objectContaining({
        subtotal: 120,
        reserva: expect.objectContaining({ id_reserva: 1 }),
      }),
    ]);
    expect(result.detalles).toEqual([expect.objectContaining({ subtotal: 120 })]);
    expect(result.detalles[0]).not.toHaveProperty('reserva');
    expect(() => JSON.stringify(result)).not.toThrow();
  });

  it('rechaza una franja que se solapa con una reserva existente', async () => {
    courtRows = [cancha()];
    conflictCount = 1;

    await expect(service.crearReserva(dto())).rejects.toThrow('ya está reservada');
    expect(reservaRepository.save).not.toHaveBeenCalled();
    expect(transactionEvents.indexOf('lock:acquired')).toBeLessThan(
      transactionEvents.indexOf('conflicts:checked'),
    );
  });

  it('bloquea todas las canchas en orden determinista antes de comprobar conflictos y guardar', async () => {
    courtRows = [cancha(EstadoCancha.DISPONIBLE, 7), cancha(EstadoCancha.DISPONIBLE, 3)];
    const multiCourtDto: CreateReservaDto = {
      ...dto(),
      detalles: [
        { codCancha: 7, hora_inicio: '08:00', hora_fin: '09:00' },
        { codCancha: 3, hora_inicio: '08:00', hora_fin: '09:00' },
      ],
    };

    await service.crearReserva(multiCourtDto);

    expect(reservaRepository.manager.transaction).toHaveBeenCalledTimes(1);
    expect(lockQueryBuilder.whereInIds).toHaveBeenCalledWith([3, 7]);
    expect(lockQueryBuilder.orderBy).toHaveBeenCalledWith('cancha.codCancha', 'ASC');
    expect(lockQueryBuilder.setLock).toHaveBeenCalledWith('pessimistic_write');
    expect(transactionEvents.indexOf('lock:acquired')).toBeLessThan(
      transactionEvents.indexOf('conflicts:checked'),
    );
    expect(transactionEvents.lastIndexOf('conflicts:checked')).toBeLessThan(
      transactionEvents.indexOf('reservation:saved'),
    );
    expect(transactionEvents.indexOf('reservation:saved')).toBeLessThan(
      transactionEvents.indexOf('details:saved'),
    );
  });
});
