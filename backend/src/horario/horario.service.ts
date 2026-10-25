import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Horario } from './horario.entity';
import { CreateHorarioDto } from './dto/create-horario.dto';
import { UpdateHorarioDto } from './dto/update-horario.dto';
import {
  calcularDuracionMinutos,
  normalizarHora,
} from '../reserva/reserva.utils';

@Injectable()
export class HorarioService {
  constructor(
    @InjectRepository(Horario)
    private readonly horarioRepo: Repository<Horario>,
  ) {}

  // RF-5: Configuración de horarios
  async create(dto: CreateHorarioDto): Promise<Horario> {
    const horaInicio = normalizarHora(dto.horaInicio);
    const horaFinal = normalizarHora(dto.horaFinal);
    const diaSemana = dto.diaSemana ?? null;
    this.validarRango(horaInicio, horaFinal);
    this.validarDia(diaSemana);
    await this.validarSolapamiento(
      horaInicio,
      horaFinal,
      diaSemana,
    );

    const horario = this.horarioRepo.create({
      horaInicio,
      horaFinal,
      diaSemana,
      activo: dto.activo ?? true,
    });
    return this.horarioRepo.save(horario);
  }

  findAll(): Promise<Horario[]> {
    return this.horarioRepo.find({
      order: { diaSemana: 'ASC', horaInicio: 'ASC' },
    });
  }

  async findOne(codHorario: number): Promise<Horario> {
    const horario = await this.horarioRepo.findOne({ where: { codHorario } });
    if (!horario) {
      throw new NotFoundException(`No se encontró el horario ${codHorario}`);
    }
    return horario;
  }

  // RF-6: Modificación de horarios
  async update(codHorario: number, dto: UpdateHorarioDto): Promise<Horario> {
    const horario = await this.findOne(codHorario);
    const horaInicio = normalizarHora(dto.horaInicio ?? horario.horaInicio);
    const horaFinal = normalizarHora(dto.horaFinal ?? horario.horaFinal);
    const diaSemana =
      dto.diaSemana !== undefined ? dto.diaSemana : horario.diaSemana;

    this.validarRango(horaInicio, horaFinal);
    this.validarDia(diaSemana);
    await this.validarSolapamiento(
      horaInicio,
      horaFinal,
      diaSemana,
      codHorario,
    );

    Object.assign(horario, {
      horaInicio,
      horaFinal,
      diaSemana,
      activo: dto.activo ?? horario.activo,
    });
    return this.horarioRepo.save(horario);
  }

  // RF-6: eliminar horario
  async remove(codHorario: number): Promise<void> {
    const horario = await this.findOne(codHorario);
    await this.horarioRepo.remove(horario);
  }

  // RF-6: "verificará que los horarios no se superpongan ni tengan una
  // hora de inicio posterior a la hora de finalización"
  private validarRango(horaInicio: string, horaFinal: string) {
    const duracion = calcularDuracionMinutos(horaInicio, horaFinal);
    if (!Number.isFinite(duracion) || duracion <= 0) {
      throw new BadRequestException(
        'La hora de inicio debe ser anterior a la hora de finalización',
      );
    }
  }

  private validarDia(diaSemana: number | null) {
    if (
      diaSemana !== null &&
      (!Number.isInteger(diaSemana) || diaSemana < 1 || diaSemana > 7)
    ) {
      throw new BadRequestException(
        'El día de la semana debe estar entre 1 (lunes) y 7 (domingo)',
      );
    }
  }

  private async validarSolapamiento(
    horaInicio: string,
    horaFinal: string,
    diaSemana: number | null,
    excluirCodHorario?: number,
  ) {
    const query = this.horarioRepo
      .createQueryBuilder('h')
      .where('h.hora_inicio < :horaFinal', { horaFinal })
      .andWhere('h.hora_final > :horaInicio', { horaInicio });

    // Una franja global (sin día) choca con todo; una franja de un día
    // concreto solo choca con la misma jornada o con franjas globales.
    if (diaSemana !== null) {
      query.andWhere('(h.dia_semana IS NULL OR h.dia_semana = :diaSemana)', {
        diaSemana,
      });
    }

    if (excluirCodHorario) {
      query.andWhere('h.cod_horario != :id', { id: excluirCodHorario });
    }

    const solapado = await query.getOne();
    if (solapado) {
      throw new BadRequestException(
        `El horario se superpone con uno existente (${normalizarHora(solapado.horaInicio)} - ${normalizarHora(solapado.horaFinal)})`,
      );
    }
  }
}
