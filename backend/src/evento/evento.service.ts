import { BadRequestException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { Cancha } from '../cancha/cancha.entity';
import { DetalleReserva } from '../detalle_reserva/entities/detalle_reserva.entity';
import { User } from '../users/entities/user.entity';
import { CreateEventoDto } from './dto/create-evento.dto';
import { UpdateEventoDto } from './dto/update-evento.dto';
import { Evento } from './entities/evento.entity';
import { EstadoEvento, TRANSICIONES_ESTADO_EVENTO } from './estado-evento.enum';

@Injectable()
export class EventoService {
  private readonly logger = new Logger(EventoService.name);

  constructor(
    @InjectRepository(Evento) private readonly eventoRepository: Repository<Evento>,
    @InjectRepository(Cancha) private readonly canchaRepository: Repository<Cancha>,
    @InjectRepository(DetalleReserva) private readonly detalleReservaRepository: Repository<DetalleReserva>,
    private readonly dataSource: DataSource,
  ) {}

  private soloFecha(fecha: string): string {
    return fecha.slice(0, 10);
  }

  private normalizarHora(hora: string): string {
    const [horas = '00', minutos = '00'] = hora.split(':');
    return `${horas.padStart(2, '0')}:${minutos.padStart(2, '0')}`;
  }

  private validarRango(fechaInicio: string, horaInicio: string, fechaFin: string, horaFin: string): void {
    if (`${fechaFin}T${horaFin}` <= `${fechaInicio}T${horaInicio}`) {
      throw new BadRequestException('El rango de fechas y horas del evento no es válido.');
    }
  }

  private async canchasDe(dto: { cod_canchas?: number[] }) {
    if (!dto.cod_canchas?.length) return [];
    const codCanchas = [...new Set(dto.cod_canchas)];
    const canchas = await this.canchaRepository.find({ where: { codCancha: In(codCanchas) } });
    if (canchas.length !== codCanchas.length) throw new BadRequestException('Una o más canchas no existen.');
    return canchas;
  }

  private async validarSinSolapeEventos(
    codCanchas: number[],
    fechaInicio: string,
    horaInicio: string,
    fechaFin: string,
    horaFin: string,
    excluirId?: number,
  ): Promise<void> {
    if (!codCanchas.length) return;
    const consulta = this.eventoRepository
      .createQueryBuilder('evento')
      .innerJoin('evento.canchas', 'cancha', 'cancha.codCancha IN (:...codCanchas)', { codCanchas })
      .where('evento.estado <> :cancelado', { cancelado: EstadoEvento.CANCELADO })
      .andWhere('evento.fecha_inicio <= :fechaFin', { fechaFin })
      .andWhere('evento.fecha_fin >= :fechaInicio', { fechaInicio })
      .andWhere('evento.hora_inicio < :horaFin', { horaFin })
      .andWhere('evento.hora_fin > :horaInicio', { horaInicio });
    if (excluirId !== undefined) {
      consulta.andWhere('evento.id_evento <> :excluirId', { excluirId });
    }
    const conflicto = await consulta.getOne();
    if (conflicto) {
      throw new BadRequestException(`El evento "${conflicto.nombre}" ya ocupa una de las canchas seleccionadas en ese rango de fechas y horas.`);
    }
  }

  private async validarSinReservas(
    codCanchas: number[],
    fechaInicio: string,
    horaInicio: string,
    fechaFin: string,
    horaFin: string,
  ): Promise<void> {
    if (!codCanchas.length) return;
    const conflicto = await this.detalleReservaRepository
      .createQueryBuilder('detalle')
      .innerJoin('detalle.reserva', 'reserva')
      .innerJoin('detalle.cancha', 'cancha')
      .where('reserva.estado NOT IN (:...estados)', { estados: ['CANCELADO', 'RECHAZADO'] })
      .andWhere('reserva.fecha_reserva::date BETWEEN :fechaInicio AND :fechaFin', { fechaInicio, fechaFin })
      .andWhere('cancha.codCancha IN (:...codCanchas)', { codCanchas })
      .andWhere('detalle.hora_inicio < :horaFin', { horaFin })
      .andWhere('detalle.hora_fin > :horaInicio', { horaInicio })
      .getOne();
    if (conflicto) {
      throw new BadRequestException('Una de las canchas seleccionadas tiene reservas activas dentro del rango de fechas y horas del evento.');
    }
  }

  async create(dto: CreateEventoDto, administradorId: string) {
    const fechaInicio = this.soloFecha(dto.fecha_inicio);
    const fechaFin = this.soloFecha(dto.fecha_fin);
    const horaInicio = this.normalizarHora(dto.hora_inicio);
    const horaFin = this.normalizarHora(dto.hora_fin);
    const hoy = new Date().toISOString().slice(0, 10);

    if (fechaInicio < hoy) {
      throw new BadRequestException('La fecha de inicio del evento no puede ser anterior a hoy.');
    }
    this.validarRango(fechaInicio, horaInicio, fechaFin, horaFin);

    const canchas = await this.canchasDe(dto);
    const codCanchas = canchas.map((cancha) => cancha.codCancha);
    await this.validarSinSolapeEventos(codCanchas, fechaInicio, horaInicio, fechaFin, horaFin);
    await this.validarSinReservas(codCanchas, fechaInicio, horaInicio, fechaFin, horaFin);

    const evento = this.eventoRepository.create({
      nombre: dto.nombre,
      descripcion: dto.descripcion ?? null,
      tipoEvento: dto.tipo_evento,
      fechaInicio,
      fechaFin,
      horaInicio,
      horaFin,
      estado: dto.estado ?? EstadoEvento.PROGRAMADO,
      administrador: { id: administradorId } as User,
      canchas,
    });
    return this.eventoRepository.save(evento);
  }

  findAll() {
    return this.eventoRepository.find({ relations: { administrador: true, canchas: true }, order: { fechaInicio: 'ASC' } });
  }

  async findOne(id: number) {
    const evento = await this.eventoRepository.findOne({ where: { id_evento: id }, relations: { administrador: true, canchas: true } });
    if (!evento) throw new NotFoundException('El evento no existe.');
    return evento;
  }

  async update(id: number, dto: UpdateEventoDto) {
    const evento = await this.findOne(id);

    const fechaInicio = dto.fecha_inicio ? this.soloFecha(dto.fecha_inicio) : this.soloFecha(evento.fechaInicio);
    const fechaFin = dto.fecha_fin ? this.soloFecha(dto.fecha_fin) : this.soloFecha(evento.fechaFin);
    const horaInicio = dto.hora_inicio ? this.normalizarHora(dto.hora_inicio) : this.normalizarHora(evento.horaInicio);
    const horaFin = dto.hora_fin ? this.normalizarHora(dto.hora_fin) : this.normalizarHora(evento.horaFin);
    const canchas = dto.cod_canchas !== undefined ? await this.canchasDe(dto) : evento.canchas;
    const codCanchas = canchas.map((cancha) => cancha.codCancha);

    this.validarRango(fechaInicio, horaInicio, fechaFin, horaFin);
    await this.validarSinSolapeEventos(codCanchas, fechaInicio, horaInicio, fechaFin, horaFin, id);
    await this.validarSinReservas(codCanchas, fechaInicio, horaInicio, fechaFin, horaFin);

    if (dto.estado !== undefined && dto.estado !== evento.estado) {
      const permitidos = TRANSICIONES_ESTADO_EVENTO[evento.estado as EstadoEvento] ?? [];
      if (!permitidos.includes(dto.estado)) {
        throw new BadRequestException(`No se puede cambiar el estado de "${evento.estado}" a "${dto.estado}".`);
      }
    }

    if (dto.nombre !== undefined) evento.nombre = dto.nombre;
    if (dto.descripcion !== undefined) evento.descripcion = dto.descripcion;
    if (dto.tipo_evento !== undefined) evento.tipoEvento = dto.tipo_evento;
    if (dto.fecha_inicio !== undefined) evento.fechaInicio = fechaInicio;
    if (dto.fecha_fin !== undefined) evento.fechaFin = fechaFin;
    if (dto.hora_inicio !== undefined) evento.horaInicio = horaInicio;
    if (dto.hora_fin !== undefined) evento.horaFin = horaFin;
    if (dto.estado !== undefined) evento.estado = dto.estado;
    if (dto.cod_canchas !== undefined) evento.canchas = canchas;
    return this.eventoRepository.save(evento);
  }

  async remove(id: number) {
    const evento = await this.findOne(id);
    await this.eventoRepository.remove(evento);
    return { message: 'Evento eliminado correctamente.' };
  }

  private async consulta<T>(sql: string, parametros: unknown[] = []): Promise<T[]> {
    try {
      return await this.dataSource.query(sql, parametros);
    } catch (error) {
      this.logger.warn(`Consulta de eventos no disponible (${error instanceof Error ? error.name : 'error desconocido'}).`);
      throw new ServiceUnavailableException('No se pudo consultar el resumen de eventos en este momento.');
    }
  }

  private numero(valor: unknown): number {
    const resultado = Number(valor);
    return Number.isFinite(resultado) ? resultado : 0;
  }

  private filtroRango(desde?: string, hasta?: string): { sql: string; parametros: unknown[] } {
    const condiciones: string[] = [];
    const parametros: unknown[] = [];
    if (desde) {
      parametros.push(desde);
      condiciones.push(`e.fecha_fin >= $${parametros.length}`);
    }
    if (hasta) {
      parametros.push(hasta);
      condiciones.push(`e.fecha_inicio <= $${parametros.length}`);
    }
    return { sql: condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '', parametros };
  }

  async resumen(desde?: string, hasta?: string) {
    if (desde && hasta && desde > hasta) {
      throw new BadRequestException('La fecha inicial no puede ser posterior a la fecha final.');
    }
    const { sql, parametros } = this.filtroRango(desde, hasta);

    const [porEstado, porTipo, porCancha] = await Promise.all([
      this.consulta<{ estado: string; total: string }>(
        `SELECT e.estado AS estado, COUNT(*)::int AS total FROM evento e ${sql} GROUP BY e.estado ORDER BY e.estado`,
        parametros,
      ),
      this.consulta<{ tipo: string; total: string }>(
        `SELECT e.tipo_evento AS tipo, COUNT(*)::int AS total FROM evento e ${sql} GROUP BY e.tipo_evento ORDER BY total DESC, e.tipo_evento`,
        parametros,
      ),
      this.consulta<{ cancha: string; eventos: string }>(
        `SELECT c.nombre_cancha AS cancha, COUNT(DISTINCT e.id_evento)::int AS eventos FROM cancha c INNER JOIN evento_cancha ec ON ec.cod_cancha = c.cod_cancha INNER JOIN evento e ON e.id_evento = ec.id_evento ${sql} GROUP BY c.nombre_cancha ORDER BY eventos DESC, c.nombre_cancha`,
        parametros,
      ),
    ]);

    return {
      rango: { desde: desde ?? null, hasta: hasta ?? null },
      totalEventos: porEstado.reduce((total, fila) => total + this.numero(fila.total), 0),
      porEstado: porEstado.map((fila) => ({ estado: fila.estado, total: this.numero(fila.total) })),
      porTipo: porTipo.map((fila) => ({ tipo: fila.tipo, total: this.numero(fila.total) })),
      porCancha: porCancha.map((fila) => ({ cancha: fila.cancha, eventos: this.numero(fila.eventos) })),
      generadoEn: new Date().toISOString(),
    };
  }
}
