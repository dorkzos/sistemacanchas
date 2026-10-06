import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { CreateReservaDto } from './dto/create-reserva.dto';
import { UpdateReservaDto } from './dto/update-reserva.dto';
import { Reserva} from './entities/reserva.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DetalleReserva } from '../detalle_reserva/entities/detalle_reserva.entity';
import { In } from 'typeorm';
import { Cancha, EstadoCancha } from '../cancha/cancha.entity';
import { DisponibilidadService } from '../disponibilidad/disponibilidad.service';
import { NotificacionService } from '../notificacion/notificacion.service';

function normalizarHora(hora: string | null | undefined): string {
  if (typeof hora !== 'string' || !hora.includes(':')) return '00:00';
  const [horas = '00', minutos = '00'] = hora.split(':');
  return `${horas.padStart(2, '0')}:${minutos.padStart(2, '0')}`;
}

@Injectable()
export class ReservaService {
  private readonly logger = new Logger(ReservaService.name);

  constructor(
    @InjectRepository(Reserva)
    private readonly reservaRepositorio : Repository<Reserva>,
    @InjectRepository(DetalleReserva)
    private readonly detalleRepositorio: Repository<DetalleReserva>,
    @InjectRepository(Cancha)
    private readonly canchaRepositorio: Repository<Cancha>,
    private readonly disponibilidadService: DisponibilidadService,
    private readonly notificaciones: NotificacionService,
    ){}
  async crearReserva(createReservaDto: CreateReservaDto) {

    if (!createReservaDto?.detalles || !Array.isArray(createReservaDto.detalles) || createReservaDto.detalles.length === 0) {
      throw new BadRequestException('La reserva debe incluir al menos una cancha.');
    }
    if (!createReservaDto.id_usuario || typeof createReservaDto.id_usuario !== 'string') {
      throw new BadRequestException('La reserva debe incluir un usuario válido.');
    }
    const idsCanchas = createReservaDto.detalles.map( d=> d.codCancha);
    if (!idsCanchas.length || new Set(idsCanchas).size !== idsCanchas.length) {
      throw new BadRequestException('La reserva debe incluir canchas distintas.');
    }

    for (const detalle of createReservaDto.detalles) {
      if (detalle.hora_fin <= detalle.hora_inicio) {
        throw new BadRequestException('La hora final debe ser posterior a la hora inicial.');
      }
    }

    const canchas = await this.canchaRepositorio.find({
      where: {codCancha: In(idsCanchas)}
    })

    if(canchas.length !== idsCanchas.length){
      throw new BadRequestException('No existe la cancha');
    }

    for (const cancha of canchas) {
      if (String(cancha.estado).trim().toLocaleLowerCase('es') !== EstadoCancha.DISPONIBLE.toLocaleLowerCase('es')) {
        throw new BadRequestException(`La cancha ${cancha.nombreCancha} no está disponible para reservas.`);
      }
    }

    for (const item of createReservaDto.detalles) {
      const horariosConfigurados = await this.disponibilidadService.horariosDeCancha(item.codCancha);

      // Mantiene el comportamiento anterior para canchas sin configuración horaria.
      // Cuando hay franjas asignadas, la reserva debe coincidir exactamente con una.
      if (horariosConfigurados.length === 0) continue;

      const coincideConHorario = horariosConfigurados.some((horario) =>
        normalizarHora(horario.horaInicio) === normalizarHora(item.hora_inicio) &&
        normalizarHora(horario.horaFinal) === normalizarHora(item.hora_fin),
      );

      if (!coincideConHorario) {
        throw new BadRequestException(
          `El horario ${item.hora_inicio}-${item.hora_fin} no está configurado para la cancha ${item.codCancha}.`,
        );
      }
    }

    const fechaReserva = createReservaDto.fecha_reserva ?? new Date().toISOString();
    const fechaDia = fechaReserva.slice(0, 10);

    const reservaCreada = await this.reservaRepositorio.manager.transaction(async (manager) => {
      const idsCanchasOrdenados = [...idsCanchas].sort((a, b) => a - b);
      const canchasBloqueadas = await manager
        .getRepository(Cancha)
        .createQueryBuilder('cancha')
        .whereInIds(idsCanchasOrdenados)
        .orderBy('cancha.codCancha', 'ASC')
        .setLock('pessimistic_write')
        .getMany();

      if (canchasBloqueadas.length !== idsCanchasOrdenados.length) {
        throw new BadRequestException('No existe la cancha');
      }

      for (const cancha of canchasBloqueadas) {
        if (String(cancha.estado).trim().toLocaleLowerCase('es') !== EstadoCancha.DISPONIBLE.toLocaleLowerCase('es')) {
          throw new BadRequestException(`La cancha ${cancha.nombreCancha} no está disponible para reservas.`);
        }
      }

      const detalleRepositorio = manager.getRepository(DetalleReserva);
      for (const item of createReservaDto.detalles) {
        const conflicto = await detalleRepositorio
          .createQueryBuilder('detalle')
          .innerJoin('detalle.reserva', 'reserva')
          .where('reserva.fecha_reserva::date = :fechaDia', { fechaDia })
          .andWhere('reserva.estado NOT IN (:...estados)', { estados: ['CANCELADO', 'RECHAZADO'] })
          .andWhere('detalle.cod_cancha = :codCancha', { codCancha: item.codCancha })
          .andWhere('detalle.hora_inicio < :horaFin AND detalle.hora_fin > :horaInicio', {
            horaInicio: item.hora_inicio,
            horaFin: item.hora_fin,
          })
          .getCount();

        if (conflicto > 0) {
          throw new BadRequestException(`La cancha ${item.codCancha} ya está reservada en ese horario.`);
        }
      }

      const detallesArmados = createReservaDto.detalles.map((item) => {
        const cancha = canchasBloqueadas.find((c) => c.codCancha === item.codCancha);
        if (!cancha) {
          throw new BadRequestException(`No existe la cancha ${item.codCancha}`);
        }
        const cantidadHoras = 1;
        const precio = Number(cancha.precioHora);
        const subtotalCalcualdo = Number.isFinite(precio) ? precio * cantidadHoras : 0;

        return detalleRepositorio.create({
          cancha,
          hora_inicio: item.hora_inicio,
          hora_fin: item.hora_fin,
          subtotal: subtotalCalcualdo,
        });
      });

      const reservaRepositorio = manager.getRepository(Reserva);
      const nuevaReserva = reservaRepositorio.create({
        fecha_reserva: fechaReserva,
        estado: 'PENDIENTE',
        fecha_limite_pago: new Date(Date.now() + 15 * 60 * 1000),
        detalles: detallesArmados,
        usuario: { id: createReservaDto.id_usuario },
      });

      const reservaGuardada = await reservaRepositorio.save(nuevaReserva);
      const detallesGuardados = await detalleRepositorio.save(
        detallesArmados.map((detalle) => {
          detalle.reserva = reservaGuardada;
          return detalle;
        }),
      );
      reservaGuardada.detalles = detallesGuardados.map((detalle) => {
        const detalleRespuesta = { ...detalle };
        delete (detalleRespuesta as Partial<DetalleReserva>).reserva;
        return detalleRespuesta as DetalleReserva;
      });
      return reservaGuardada;
    });

    await this.notificar(
      createReservaDto.id_usuario,
      'RESERVA_PENDIENTE_PAGO',
      `La reserva ${reservaCreada.id_reserva} fue registrada y está pendiente de pago.`,
    );
    return reservaCreada;
  }

  async listarReservas() {
    return await this.reservaRepositorio.find({
      relations: { usuario: true, detalles: { cancha: true }, pagos: true },
      order: { fecha_reserva: 'DESC' },
    });
  }

  async listarReservasDeUsuario(idUsuario: string) {
    return await this.reservaRepositorio.find({
      where: { usuario: { id: idUsuario } },
      relations: { usuario: true, detalles: { cancha: true }, pagos: true },
      order: { fecha_reserva: 'DESC' },
    });
  }

  async listarUnaReserva(id: number) {
    if (!Number.isInteger(id)) {
      throw new BadRequestException('El identificador de la reserva no es válido.');
    }
    const reserva = await this.reservaRepositorio.findOne({
      where: { id_reserva: id},
      relations:{
        usuario:true,
        detalles: { cancha: true },
        pagos: true,
      }
    });
    if (!reserva) {
      throw new NotFoundException(`La reserva ${id} no existe en el sistema`);
    }
    return reserva;
  }

  async actualizarReserva(id: number, updateReservaDto: UpdateReservaDto) {
    if (!Number.isInteger(id)) {
      throw new BadRequestException('El identificador de la reserva no es válido.');
    }
    const reservaExistente = await this.reservaRepositorio.findOne({
      where: { id_reserva: id},
      relations: {
        usuario:true
      }
    })

    if(!reservaExistente){
      throw new NotFoundException(`La reserva ${id} no existe en el sistema`);
    }

    if(updateReservaDto.id_usuario !== undefined){
      if (!reservaExistente.usuario) {
        throw new BadRequestException(`La reserva ${id} no tiene un usuario asociado.`);
      }
      reservaExistente.usuario.id = updateReservaDto.id_usuario;
    }

    return await this.reservaRepositorio.save(reservaExistente);
  }

  async cancelarReserva(id: number, idUsuario?: string) {
    if (!Number.isInteger(id)) {
      throw new BadRequestException('El identificador de la reserva no es válido.');
    }
    const reservaExistente = await this.reservaRepositorio.findOne({
      where: { id_reserva:id },
      relations: { usuario: true },
    })
    if(!reservaExistente){
      throw new NotFoundException(`La reserva ${id} no existe en el sistema`);
    }

    if (idUsuario && reservaExistente.usuario?.id !== idUsuario) {
      throw new ForbiddenException('No puedes cancelar una reserva de otro usuario.');
    }

    const estabaCancelada = reservaExistente.estado === 'CANCELADO';
    reservaExistente.estado = 'CANCELADO';
    const reservaCancelada = await this.reservaRepositorio.save(reservaExistente);
    if (!estabaCancelada) {
      await this.notificar(
        reservaExistente.usuario?.id ?? idUsuario ?? '',
        'RESERVA_CANCELADA',
        `La reserva ${reservaExistente.id_reserva} fue cancelada.`,
      );
    }
    return reservaCancelada;
  }

  private async notificar(usuarioId: string, tipo: string, mensaje: string): Promise<void> {
    if (!usuarioId) return;
    try {
      await this.notificaciones.create(usuarioId, tipo, mensaje);
    } catch (error) {
      this.logger.warn(`No se pudo registrar una notificación de reserva (${error instanceof Error ? error.name : 'error'}).`);
    }
  }
}
