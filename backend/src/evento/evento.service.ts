import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Cancha } from '../cancha/cancha.entity';
import { User } from '../users/entities/user.entity';
import { CreateEventoDto } from './dto/create-evento.dto';
import { UpdateEventoDto } from './dto/update-evento.dto';
import { Evento } from './entities/evento.entity';

@Injectable()
export class EventoService {
  constructor(
    @InjectRepository(Evento) private readonly eventoRepository: Repository<Evento>,
    @InjectRepository(Cancha) private readonly canchaRepository: Repository<Cancha>,
  ) {}

  private async canchasDe(dto: { cod_canchas?: number[] }) {
    if (!dto.cod_canchas?.length) return [];
    const canchas = await this.canchaRepository.find({ where: { codCancha: In(dto.cod_canchas) } });
    if (canchas.length !== dto.cod_canchas.length) throw new BadRequestException('Una o más canchas no existen.');
    return canchas;
  }

  async create(dto: CreateEventoDto, administradorId: string) {
    if (!administradorId) {
      throw new BadRequestException('No se pudo identificar al administrador.');
    }
    if (!dto?.fecha_inicio || !dto?.fecha_fin || !dto?.hora_inicio || !dto?.hora_fin) {
      throw new BadRequestException('El rango de fechas u horas del evento no es válido.');
    }
    if (dto.fecha_fin < dto.fecha_inicio || dto.hora_fin <= dto.hora_inicio) {
      throw new BadRequestException('El rango de fechas u horas del evento no es válido.');
    }
    const canchas = await this.canchasDe(dto);
    const evento = this.eventoRepository.create({
      nombre: dto.nombre,
      descripcion: dto.descripcion ?? null,
      tipoEvento: dto.tipo_evento,
      fechaInicio: dto.fecha_inicio,
      fechaFin: dto.fecha_fin,
      horaInicio: dto.hora_inicio,
      horaFin: dto.hora_fin,
      estado: dto.estado ?? 'PROGRAMADO',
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
    if (dto.fecha_inicio && dto.fecha_fin && dto.fecha_fin < dto.fecha_inicio) throw new BadRequestException('El rango de fechas no es válido.');
    if (dto.hora_inicio && dto.hora_fin && dto.hora_fin <= dto.hora_inicio) throw new BadRequestException('El rango de horas no es válido.');
    if (dto.nombre !== undefined) evento.nombre = dto.nombre;
    if (dto.descripcion !== undefined) evento.descripcion = dto.descripcion;
    if (dto.tipo_evento !== undefined) evento.tipoEvento = dto.tipo_evento;
    if (dto.fecha_inicio !== undefined) evento.fechaInicio = dto.fecha_inicio;
    if (dto.fecha_fin !== undefined) evento.fechaFin = dto.fecha_fin;
    if (dto.hora_inicio !== undefined) evento.horaInicio = dto.hora_inicio;
    if (dto.hora_fin !== undefined) evento.horaFin = dto.hora_fin;
    if (dto.estado !== undefined) evento.estado = dto.estado;
    if (dto.cod_canchas !== undefined) evento.canchas = await this.canchasDe(dto);
    return this.eventoRepository.save(evento);
  }

  async remove(id: number) {
    const evento = await this.findOne(id);
    await this.eventoRepository.remove(evento);
    return { message: 'Evento eliminado correctamente.' };
  }
}
