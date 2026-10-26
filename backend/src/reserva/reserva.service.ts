import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { DataSource, In, Repository } from 'typeorm';
import { Cancha, EstadoCancha } from '../cancha/cancha.entity';
import { DetalleReserva } from '../detalle_reserva/entities/detalle_reserva.entity';
import { DisponibilidadService } from '../disponibilidad/disponibilidad.service';
import { NotificacionService } from '../notificacion/notificacion.service';
import { Pago } from '../pago/entities/pago.entity';
import { PagoEstado } from '../pago/pago.enums';
import { User } from '../users/entities/user.entity';
import { CreateReservaClienteDto } from './dto/create-reserva-cliente.dto';
import { CreateReservaDto } from './dto/create-reserva.dto';
import { ListarReservasQueryDto } from './dto/listar-reservas-query.dto';
import { UpdateReservaDto } from './dto/update-reserva.dto';
import { crearConstanciaDesdeReserva } from './constancia.util';
import { ConstanciaReserva } from './entities/constancia-reserva.entity';
import { Reserva } from './entities/reserva.entity';
import {
  ESTADOS_RESERVA_OCUPAN,
  EstadoReserva,
  esEstadoAceptado,
  esEstadoCancelable,
  esStaff,
  normalizarEstadoReserva,
} from './reserva.constants';
import {
  serializarCancha,
  serializarConstancia,
  serializarReserva,
} from './reserva.serializer';
import {
  DURACION_MAXIMA_RESERVA_MINUTOS,
  HORA_APERTURA_RESERVAS,
  HORA_CIERRE_RESERVAS,
  NOMBRES_DIA_SEMANA,
  calcularDuracionMinutos,
  calcularSubtotal,
  diaSemanaISO,
  esFechaCalendarioValida,
  fechaDesdeValor,
  fechaEnPasado,
  fechaEnZona,
  fechaLegacyTimestamp,
  generarCodigoReserva,
  horaAMinutos,
  minutosDelDiaEnZona,
  normalizarHora,
  rangoDentroDeHorarios,
  redondear2,
  ZONA_HORARIA_NEGOCIO,
} from './reserva.utils';

export type UsuarioSolicitante = {
  id: string;
  rol: string;
};

type DetalleEntrada = {
  codCancha: number;
  horaInicio: string;
  horaFin: string;
};

const RELACIONES_RESERVA = {
  usuario: true,
  detalles: { cancha: true },
  pagos: { verificadoPor: true },
  constancia: true,
} as const;

@Injectable()
export class ReservaService {
  private readonly logger = new Logger(ReservaService.name);

  constructor(
    @InjectRepository(Reserva)
    private readonly reservaRepositorio: Repository<Reserva>,
    @InjectRepository(DetalleReserva)
    private readonly detalleRepositorio: Repository<DetalleReserva>,
    @InjectRepository(Cancha)
    private readonly canchaRepositorio: Repository<Cancha>,
    @InjectRepository(ConstanciaReserva)
    private readonly constanciaRepositorio: Repository<ConstanciaReserva>,
    private readonly dataSource: DataSource,
    private readonly disponibilidadService: DisponibilidadService,
    private readonly notificaciones: NotificacionService,
  ) {}

  // ---------------------------------------------------------------------------
  // Creación
  // ---------------------------------------------------------------------------

  /** Contrato anterior: permite varias canchas y no exige token de cliente. */
  async crearReserva(createReservaDto: CreateReservaDto) {
    if (!createReservaDto?.detalles?.length) {
      throw new BadRequestException('La reserva debe incluir al menos una cancha.');
    }
    if (!createReservaDto.id_usuario) {
      throw new BadRequestException('La reserva debe incluir un usuario válido.');
    }

    const fecha =
      fechaDesdeValor(createReservaDto.fecha_reserva) || fechaEnZona();
    const entradas: DetalleEntrada[] = createReservaDto.detalles.map((detalle) => ({
      codCancha: detalle.codCancha,
      horaInicio: normalizarHora(detalle.hora_inicio),
      horaFin: normalizarHora(detalle.hora_fin),
    }));

    const reserva = await this.crearReservaInterna(
      createReservaDto.id_usuario,
      fecha,
      entradas,
      false,
    );

    await this.notificar(
      createReservaDto.id_usuario,
      'RESERVA_PENDIENTE_PAGO',
      `La reserva ${reserva.codigo} fue registrada y está pendiente de pago.`,
    );
    return reserva;
  }

  /** Contrato nuevo: una cancha por reserva y propietario tomado del JWT. */
  async crearReservaCliente(
    dto: CreateReservaClienteDto,
    usuarioId: string,
  ) {
    const fecha = fechaDesdeValor(dto.fecha);
    const reserva = await this.crearReservaInterna(
      usuarioId,
      fecha,
      [
        {
          codCancha: dto.canchaId,
          horaInicio: normalizarHora(dto.horaInicio),
          horaFin: normalizarHora(dto.horaFin),
        },
      ],
      true,
    );

    await this.notificar(
      usuarioId,
      'RESERVA_PENDIENTE_PAGO',
      `La reserva ${reserva.codigo} fue registrada. Tienes 15 minutos para subir tu comprobante de pago.`,
    );

    const completa = await this.cargarReservaCompleta(reserva.id_reserva);
    return serializarReserva(completa);
  }

  private async crearReservaInterna(
    usuarioId: string,
    fecha: string,
    entradas: DetalleEntrada[],
    exigirHorarios: boolean,
  ): Promise<Reserva> {
    if (!usuarioId) {
      throw new BadRequestException('No se pudo identificar al cliente.');
    }
    if (!fecha || !esFechaCalendarioValida(fecha)) {
      throw new BadRequestException('La fecha de la reserva no es válida.');
    }
    if (fechaEnPasado(fecha)) {
      throw new BadRequestException('No se puede reservar en una fecha pasada.');
    }
    if (!entradas.length) {
      throw new BadRequestException('La reserva debe incluir al menos una cancha.');
    }

    const idsCanchas = entradas.map((item) => item.codCancha);
    if (
      idsCanchas.some((id) => !Number.isInteger(id) || id <= 0) ||
      new Set(idsCanchas).size !== idsCanchas.length
    ) {
      throw new BadRequestException(
        'La reserva debe incluir canchas distintas y válidas.',
      );
    }

    for (const item of entradas) {
      this.validarDatosTemporales(
        fecha,
        item.horaInicio,
        item.horaFin,
        exigirHorarios,
      );
    }

    const canchas = await this.canchaRepositorio.find({
      where: { codCancha: In(idsCanchas) },
    });
    if (canchas.length !== idsCanchas.length) {
      throw new NotFoundException(
        'Una de las canchas seleccionadas no existe.',
      );
    }
    for (const cancha of canchas) {
      if (cancha.estado !== EstadoCancha.DISPONIBLE) {
        throw new BadRequestException(
          `La cancha ${cancha.nombreCancha} no está disponible para reservas.`,
        );
      }
    }

    for (const item of entradas) {
      await this.validarHorarioConfigurado(
        item.codCancha,
        fecha,
        item.horaInicio,
        item.horaFin,
        exigirHorarios,
      );
    }

    const idsOrdenados = [...idsCanchas].sort((a, b) => a - b);

    return this.dataSource.transaction(async (manager) => {
      const canchasBloqueadas = await manager
        .getRepository(Cancha)
        .createQueryBuilder('cancha')
        .whereInIds(idsOrdenados)
        .orderBy('cancha.codCancha', 'ASC')
        .setLock('pessimistic_write')
        .getMany();

      if (canchasBloqueadas.length !== idsOrdenados.length) {
        throw new NotFoundException(
          'Una de las canchas seleccionadas no existe.',
        );
      }
      for (const cancha of canchasBloqueadas) {
        if (cancha.estado !== EstadoCancha.DISPONIBLE) {
          throw new BadRequestException(
            `La cancha ${cancha.nombreCancha} no está disponible para reservas.`,
          );
        }
      }

      const detalleRepositorio = manager.getRepository(DetalleReserva);
      for (const item of entradas) {
        const conflicto = await detalleRepositorio
          .createQueryBuilder('detalle')
          .innerJoin('detalle.reserva', 'reserva')
          .where(
            'COALESCE(reserva.fecha, (reserva.fecha_reserva AT TIME ZONE :zonaHoraria)::date) = :fecha',
            { fecha, zonaHoraria: ZONA_HORARIA_NEGOCIO },
          )
          .andWhere('reserva.estado IN (:...estados)', {
            estados: ESTADOS_RESERVA_OCUPAN,
          })
          .andWhere(
            '(reserva.estado <> :estadoPendientePago OR reserva.fecha_limite_pago IS NULL OR reserva.fecha_limite_pago > :ahora)',
            {
              estadoPendientePago: EstadoReserva.PENDIENTE_PAGO,
              ahora: new Date(),
            },
          )
          .andWhere('detalle.cod_cancha = :codCancha', {
            codCancha: item.codCancha,
          })
          .andWhere(
            'detalle.hora_inicio < :horaFin AND detalle.hora_fin > :horaInicio',
            { horaInicio: item.horaInicio, horaFin: item.horaFin },
          )
          .getCount();

        if (conflicto > 0) {
          const cancha = canchasBloqueadas.find(
            (itemCancha) => itemCancha.codCancha === item.codCancha,
          );
          throw new ConflictException(
            `La cancha ${cancha?.nombreCancha ?? item.codCancha} ya está reservada en ese horario.`,
          );
        }
      }

      const detalles = entradas.map((item) => {
        const cancha = canchasBloqueadas.find(
          (itemCancha) => itemCancha.codCancha === item.codCancha,
        );
        if (!cancha) {
          throw new BadRequestException(
            `No existe la cancha ${item.codCancha}.`,
          );
        }
        const duracion = calcularDuracionMinutos(
          item.horaInicio,
          item.horaFin,
        );
        const precioHora = Number(cancha.precioHora) || 0;
        return detalleRepositorio.create({
          cancha,
          hora_inicio: item.horaInicio,
          hora_fin: item.horaFin,
          duracionMinutos: duracion,
          precioHora,
          subtotal: calcularSubtotal(precioHora, duracion),
        });
      });

      const total = redondear2(
        detalles.reduce((suma, detalle) => suma + Number(detalle.subtotal), 0),
      );
      const codigo = generarCodigoReserva(
        fecha,
        randomBytes(4).toString('hex'),
      );

      const reservaRepositorio = manager.getRepository(Reserva);
      const nuevaReserva = reservaRepositorio.create({
        codigo,
        fecha,
        fecha_reserva: fechaLegacyTimestamp(fecha),
        estado: EstadoReserva.PENDIENTE_PAGO,
        fecha_limite_pago: new Date(Date.now() + 15 * 60 * 1000),
        total,
        usuario: { id: usuarioId } as User,
      });
      const reservaGuardada = await reservaRepositorio.save(nuevaReserva);

      const detallesGuardados = await detalleRepositorio.save(
        detalles.map((detalle) => {
          detalle.reserva = reservaGuardada;
          return detalle;
        }),
      );
      reservaGuardada.detalles = detallesGuardados.map((detalle) => {
        const respuesta = { ...detalle };
        delete (respuesta as Partial<DetalleReserva>).reserva;
        return respuesta as DetalleReserva;
      });
      return reservaGuardada;
    });
  }

  // ---------------------------------------------------------------------------
  // Consultas
  // ---------------------------------------------------------------------------

  async obtenerDisponibilidad(codCancha: number, fecha: string) {
    if (!Number.isInteger(codCancha) || codCancha <= 0) {
      throw new BadRequestException('La cancha no es válida.');
    }
    if (!fecha || !esFechaCalendarioValida(fecha)) {
      throw new BadRequestException('La fecha consultada no es válida.');
    }
    if (fechaEnPasado(fecha)) {
      throw new BadRequestException(
        'No se puede consultar la disponibilidad de una fecha pasada.',
      );
    }

    const cancha = await this.canchaRepositorio.findOne({
      where: { codCancha },
    });
    if (!cancha) {
      throw new NotFoundException(`No se encontró la cancha ${codCancha}.`);
    }

    const dia = diaSemanaISO(fecha);
    const todos = await this.disponibilidadService.horariosDeCancha(codCancha);
    const horarios = todos
      .filter(
        (horario) =>
          horario.activo !== false &&
          (horario.diaSemana == null || horario.diaSemana === dia),
      )
      .sort(
        (a, b) =>
          horaAMinutos(a.horaInicio) - horaAMinutos(b.horaInicio),
      );

    const ocupadas = await this.detalleRepositorio
      .createQueryBuilder('detalle')
      .innerJoin('detalle.reserva', 'reserva')
      .where(
        'COALESCE(reserva.fecha, (reserva.fecha_reserva AT TIME ZONE :zonaHoraria)::date) = :fecha',
        { fecha, zonaHoraria: ZONA_HORARIA_NEGOCIO },
      )
      .andWhere('reserva.estado IN (:...estados)', {
        estados: ESTADOS_RESERVA_OCUPAN,
      })
      .andWhere(
        '(reserva.estado <> :estadoPendientePago OR reserva.fecha_limite_pago IS NULL OR reserva.fecha_limite_pago > :ahora)',
        {
          estadoPendientePago: EstadoReserva.PENDIENTE_PAGO,
          ahora: new Date(),
        },
      )
      .andWhere('detalle.cod_cancha = :codCancha', { codCancha })
      .select('detalle.hora_inicio', 'horaInicio')
      .addSelect('detalle.hora_fin', 'horaFin')
      .addSelect('reserva.estado', 'estado')
      .orderBy('detalle.hora_inicio', 'ASC')
      .getRawMany<{ horaInicio: string; horaFin: string; estado: string }>();

    return {
      fecha,
      diaSemana: dia,
      nombreDia: NOMBRES_DIA_SEMANA[dia],
      zonaHoraria: ZONA_HORARIA_NEGOCIO,
      cancha: serializarCancha(cancha),
      horarios: horarios.map((horario) => ({
        id: horario.codHorario,
        canchaId: codCancha,
        diaSemana: horario.diaSemana ?? null,
        horaInicio: normalizarHora(horario.horaInicio),
        horaFin: normalizarHora(horario.horaFinal),
        activo: horario.activo !== false,
      })),
      reservasOcupadas: ocupadas.map((item) => ({
        horaInicio: normalizarHora(item.horaInicio),
        horaFin: normalizarHora(item.horaFin),
        estado: normalizarEstadoReserva(item.estado),
      })),
    };
  }

  /** Contrato anterior: devuelve entidades sin serializar. */
  async listarReservas() {
    return this.reservaRepositorio.find({
      relations: RELACIONES_RESERVA,
      order: { fecha: 'DESC', id_reserva: 'DESC' },
    });
  }

  async listarReservasStaff(filtros: ListarReservasQueryDto = {}) {
    const consulta = this.reservaRepositorio
      .createQueryBuilder('reserva')
      .leftJoinAndSelect('reserva.usuario', 'usuario')
      .leftJoinAndSelect('reserva.detalles', 'detalle')
      .leftJoinAndSelect('detalle.cancha', 'cancha')
      .leftJoinAndSelect('reserva.pagos', 'pago')
      .leftJoinAndSelect('pago.verificadoPor', 'verificador')
      .leftJoinAndSelect('reserva.constancia', 'constancia');

    if (filtros.estado) {
      if (normalizarEstadoReserva(filtros.estado) === EstadoReserva.ACEPTADO) {
        consulta.andWhere('reserva.estado IN (:...estados)', {
          estados: [EstadoReserva.ACEPTADO, EstadoReserva.CONFIRMADA],
        });
      } else {
        consulta.andWhere('reserva.estado = :estado', {
          estado: filtros.estado,
        });
      }
    }
    if (filtros.fecha) {
      if (!esFechaCalendarioValida(filtros.fecha)) {
        throw new BadRequestException('La fecha del filtro no es válida.');
      }
      consulta.andWhere(
        'COALESCE(reserva.fecha, (reserva.fecha_reserva AT TIME ZONE :zonaHoraria)::date) = :fecha',
        { fecha: filtros.fecha },
      );
      consulta.setParameter('zonaHoraria', ZONA_HORARIA_NEGOCIO);
    }
    if (filtros.canchaId) {
      consulta.andWhere(
        `EXISTS (
          SELECT 1 FROM detalle_reserva detalle_filtro
          WHERE detalle_filtro.id_reserva = reserva.id_reserva
            AND detalle_filtro.cod_cancha = :canchaId
        )`,
        { canchaId: filtros.canchaId },
      );
    }

    const reservas = await consulta
      .orderBy('reserva.created_at', 'DESC')
      .addOrderBy('reserva.id_reserva', 'DESC')
      .getMany();
    return reservas.map(serializarReserva);
  }

  /** Contrato anterior: devuelve entidades sin serializar. */
  async listarReservasDeUsuario(idUsuario: string) {
    return this.reservaRepositorio.find({
      where: { usuario: { id: idUsuario } },
      relations: RELACIONES_RESERVA,
      order: { fecha: 'DESC', id_reserva: 'DESC' },
    });
  }

  async listarMisReservas(idUsuario: string) {
    const reservas = await this.reservaRepositorio.find({
      where: { usuario: { id: idUsuario } },
      relations: RELACIONES_RESERVA,
      order: { created_at: 'DESC', id_reserva: 'DESC' },
    });
    return reservas.map(serializarReserva);
  }

  /** Contrato anterior: sin comprobación de propiedad (lo hace el controlador). */
  async listarUnaReserva(id: number) {
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestException(
        'El identificador de la reserva no es válido.',
      );
    }
    const reserva = await this.cargarReservaCompleta(id);
    if (!reserva) {
      throw new NotFoundException(`La reserva ${id} no existe en el sistema.`);
    }
    return reserva;
  }

  async obtenerReserva(id: number, usuario: UsuarioSolicitante) {
    const reserva = await this.buscarReservaConAcceso(id, usuario);
    return serializarReserva(reserva);
  }

  async actualizarReserva(id: number, updateReservaDto: UpdateReservaDto) {
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestException(
        'El identificador de la reserva no es válido.',
      );
    }
    const reserva = await this.reservaRepositorio.findOne({
      where: { id_reserva: id },
      relations: { usuario: true },
    });
    if (!reserva) {
      throw new NotFoundException(`La reserva ${id} no existe en el sistema.`);
    }
    if (updateReservaDto.id_usuario !== undefined) {
      if (!updateReservaDto.id_usuario) {
        throw new BadRequestException(
          'La reserva debe tener un usuario asociado.',
        );
      }
      reserva.usuario = { id: updateReservaDto.id_usuario } as User;
    }
    return this.reservaRepositorio.save(reserva);
  }

  // ---------------------------------------------------------------------------
  // Cancelación
  // ---------------------------------------------------------------------------

  /** Contrato anterior; el controlador decide si el cliente es el propietario. */
  async cancelarReserva(id: number, idUsuario?: string) {
    const reserva = await this.listarUnaReserva(id);
    if (idUsuario && reserva.usuario?.id !== idUsuario) {
      throw new ForbiddenException(
        'No puedes cancelar una reserva de otro usuario.',
      );
    }
    if (!esEstadoCancelable(reserva.estado)) {
      throw new BadRequestException(
        `La reserva no se puede cancelar en estado ${normalizarEstadoReserva(reserva.estado)}.`,
      );
    }
    const cancelada = await this.ejecutarCancelacion(id);
    await this.notificar(
      reserva.usuario?.id ?? idUsuario ?? '',
      'RESERVA_CANCELADA',
      `La reserva ${reserva.codigo} fue cancelada.`,
    );
    return cancelada;
  }

  async cancelarReservaNueva(id: number, usuario: UsuarioSolicitante) {
    const reserva = await this.buscarReservaConAcceso(id, usuario);
    if (!esEstadoCancelable(reserva.estado)) {
      throw new BadRequestException(
        `La reserva no se puede cancelar en estado ${normalizarEstadoReserva(reserva.estado)}.`,
      );
    }
    await this.ejecutarCancelacion(id);
    await this.notificar(
      reserva.usuario?.id,
      'RESERVA_CANCELADA',
      `La reserva ${reserva.codigo} fue cancelada.`,
    );
    const actualizada = await this.cargarReservaCompleta(id);
    return serializarReserva(actualizada);
  }

  private async ejecutarCancelacion(id: number): Promise<Reserva> {
    return this.dataSource.transaction(async (manager) => {
      const reserva = await manager.findOne(Reserva, {
        where: { id_reserva: id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!reserva) {
        throw new NotFoundException(`La reserva ${id} no existe.`);
      }
      if (!esEstadoCancelable(reserva.estado)) {
        throw new BadRequestException(
          'La reserva ya no se puede cancelar en su estado actual.',
        );
      }

      reserva.estado = EstadoReserva.CANCELADO;
      reserva.fecha_limite_pago = null;
      await manager.save(reserva);
      await manager
        .createQueryBuilder()
        .update(Pago)
        .set({
          estado: PagoEstado.RECHAZADO,
          observacion: 'Reserva cancelada.',
          updatedAt: new Date(),
        })
        .where('id_reserva = :id AND estado = :estado', {
          id,
          estado: PagoEstado.PENDIENTE,
        })
        .execute();
      return reserva;
    });
  }

  // ---------------------------------------------------------------------------
  // Constancia / detalle inmutable
  // ---------------------------------------------------------------------------

  async obtenerDetalleReserva(id: number, usuario: UsuarioSolicitante) {
    const reserva = await this.buscarReservaConAcceso(id, usuario);
    let constancia = reserva.constancia;
    if (!constancia) {
      if (!esEstadoAceptado(reserva.estado)) {
        throw new NotFoundException(
          'La reserva aún no tiene una constancia porque su pago no ha sido aprobado.',
        );
      }
      constancia = await this.crearConstanciaParaReserva(id);
    }
    return serializarConstancia(constancia, id);
  }

  async crearConstanciaParaReserva(id: number): Promise<ConstanciaReserva> {
    const existente = await this.constanciaRepositorio.findOne({
      where: { reserva: { id_reserva: id } },
      relations: { reserva: true },
    });
    if (existente) return existente;

    return this.dataSource.transaction(async (manager) => {
      const bloqueada = await manager.findOne(Reserva, {
        where: { id_reserva: id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!bloqueada) {
        throw new NotFoundException(`La reserva ${id} no existe.`);
      }
      const reserva = await manager.findOne(Reserva, {
        where: { id_reserva: id },
        relations: {
          usuario: true,
          detalles: { cancha: true },
          constancia: true,
        },
      });
      if (!reserva) {
        throw new NotFoundException(`La reserva ${id} no existe.`);
      }
      const constancia = await crearConstanciaDesdeReserva(manager, reserva);
      if (!constancia) {
        throw new ConflictException(
          'Las reservas antiguas con varias canchas no tienen una constancia individual. Consulta el detalle completo de la reserva.',
        );
      }
      return constancia;
    });
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  private async cargarReservaCompleta(id: number): Promise<Reserva> {
    const reserva = await this.reservaRepositorio.findOne({
      where: { id_reserva: id },
      relations: RELACIONES_RESERVA,
    });
    if (!reserva) {
      throw new NotFoundException(`La reserva ${id} no existe.`);
    }
    return reserva;
  }

  private async buscarReservaConAcceso(
    id: number,
    usuario: UsuarioSolicitante,
  ): Promise<Reserva> {
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestException(
        'El identificador de la reserva no es válido.',
      );
    }
    const reserva = await this.cargarReservaCompleta(id);
    if (!esStaff(usuario.rol) && reserva.usuario?.id !== usuario.id) {
      throw new ForbiddenException(
        'No tienes acceso a esta reserva.',
      );
    }
    return reserva;
  }

  private validarDatosTemporales(
    fecha: string,
    horaInicio: string,
    horaFin: string,
    exigirHorarios = false,
  ): void {
    if (!esFechaCalendarioValida(fecha)) {
      throw new BadRequestException('La fecha de la reserva no es válida.');
    }
    if (fechaEnPasado(fecha)) {
      throw new BadRequestException(
        'No se puede reservar en una fecha pasada.',
      );
    }
    if (!horaInicio || !horaFin) {
      throw new BadRequestException(
        'Las horas de inicio y fin deben tener formato HH:mm.',
      );
    }
    const duracion = calcularDuracionMinutos(horaInicio, horaFin);
    if (!Number.isFinite(duracion) || duracion <= 0) {
      throw new BadRequestException(
        'La hora final debe ser posterior a la hora inicial.',
      );
    }
    const inicio = horaAMinutos(horaInicio);
    const fin = horaAMinutos(horaFin);
    const limiteSuperior = exigirHorarios ? 24 * 60 : HORA_CIERRE_RESERVAS;
    if (inicio < HORA_APERTURA_RESERVAS || fin > limiteSuperior) {
      throw new BadRequestException(
        exigirHorarios
          ? 'El horario de la reserva debe comenzar desde las 08:00 y ser válido dentro de la atención configurada.'
          : 'El horario de la reserva debe estar entre las 08:00 y las 20:00.',
      );
    }
    if (duracion > DURACION_MAXIMA_RESERVA_MINUTOS) {
      throw new BadRequestException(
        'La reserva no puede superar las 4 horas.',
      );
    }
    if (
      fecha === fechaEnZona() &&
      horaAMinutos(horaInicio) <= minutosDelDiaEnZona()
    ) {
      throw new BadRequestException(
        'La hora de inicio ya pasó para la fecha seleccionada.',
      );
    }
  }

  private async validarHorarioConfigurado(
    codCancha: number,
    fecha: string,
    horaInicio: string,
    horaFin: string,
    exigirHorarios: boolean,
  ): Promise<void> {
    const horarios = await this.disponibilidadService.horariosDeCancha(
      codCancha,
    );
    const activos = horarios.filter((horario) => horario.activo !== false);
    if (activos.length === 0) {
      if (exigirHorarios) {
        throw new BadRequestException(
          `La cancha ${codCancha} no tiene horarios de atención configurados. Contacta al administrador.`,
        );
      }
      return;
    }

    const dia = diaSemanaISO(fecha);
    const delDia = activos.filter(
      (horario) => horario.diaSemana == null || horario.diaSemana === dia,
    );
    if (delDia.length === 0) {
      throw new BadRequestException(
        `La cancha ${codCancha} no atiende el ${NOMBRES_DIA_SEMANA[dia].toLowerCase()}.`,
      );
    }
    if (!rangoDentroDeHorarios(horaInicio, horaFin, delDia, dia)) {
      throw new BadRequestException(
        `El horario ${horaInicio}-${horaFin} está fuera de la atención de la cancha ${codCancha}.`,
      );
    }
  }

  private async notificar(
    usuarioId: string | undefined,
    tipo: string,
    mensaje: string,
  ): Promise<void> {
    if (!usuarioId) return;
    try {
      await this.notificaciones.create(usuarioId, tipo, mensaje);
    } catch (error) {
      this.logger.warn(
        `No se pudo registrar una notificación de reserva (${error instanceof Error ? error.name : 'error'}).`,
      );
    }
  }
}
