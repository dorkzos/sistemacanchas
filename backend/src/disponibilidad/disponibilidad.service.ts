import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Disponibilidad } from './disponibilidad.entity';
import { Cancha } from '../cancha/cancha.entity';
import { Horario } from '../horario/horario.entity';
import {
  calcularDuracionMinutos,
  normalizarHora,
  rangosSeSolapan,
} from '../reserva/reserva.utils';

export type CrearFranjaHoraria = {
  diaSemana: number;
  horaInicio: string;
  horaFin: string;
  activo?: boolean;
};

@Injectable()
export class DisponibilidadService {
  constructor(
    @InjectRepository(Disponibilidad)
    private readonly disponibilidadRepo: Repository<Disponibilidad>,
    @InjectRepository(Cancha)
    private readonly canchaRepo: Repository<Cancha>,
    @InjectRepository(Horario)
    private readonly horarioRepo: Repository<Horario>,
  ) {}

  // Vincula un horario existente a una cancha (RF-5)
  async asignar(codCancha: number, codHorario: number): Promise<Disponibilidad> {
    const cancha = await this.canchaRepo.findOne({ where: { codCancha } });
    if (!cancha) {
      throw new NotFoundException(`No se encontró la cancha ${codCancha}`);
    }
    const horario = await this.horarioRepo.findOne({ where: { codHorario } });
    if (!horario) {
      throw new NotFoundException(`No se encontró el horario ${codHorario}`);
    }

    const yaExiste = await this.disponibilidadRepo.findOne({
      where: { codCancha, codHorario },
    });
    if (yaExiste) {
      throw new ConflictException(
        'Ese horario ya está asignado a esta cancha',
      );
    }

    const disponibilidad = this.disponibilidadRepo.create({
      codCancha,
      codHorario,
    });
    return this.disponibilidadRepo.save(disponibilidad);
  }

  /**
   * Crea una franja semanal y la vincula a la cancha. Si ya existe una franja
   * idéntica, reutiliza la fila de horario.
   */
  async crearYAsignar(
    codCancha: number,
    datos: CrearFranjaHoraria,
  ): Promise<Horario> {
    const cancha = await this.canchaRepo.findOne({ where: { codCancha } });
    if (!cancha) {
      throw new NotFoundException(`No se encontró la cancha ${codCancha}`);
    }

    const diaSemana = Number(datos.diaSemana);
    if (!Number.isInteger(diaSemana) || diaSemana < 1 || diaSemana > 7) {
      throw new BadRequestException(
        'diaSemana debe estar entre 1 (lunes) y 7 (domingo).',
      );
    }
    const horaInicio = normalizarHora(datos.horaInicio);
    const horaFin = normalizarHora(datos.horaFin);
    const duracion = calcularDuracionMinutos(horaInicio, horaFin);
    if (!horaInicio || !horaFin || !Number.isFinite(duracion) || duracion <= 0) {
      throw new BadRequestException(
        'La hora de inicio debe ser anterior a la hora de fin.',
      );
    }

    const existentes = await this.horariosDeCancha(codCancha);
    const solapado = existentes.find((horario) => {
      if (horario.activo === false) return false;
      const mismoDia =
        horario.diaSemana == null || horario.diaSemana === diaSemana;
      if (!mismoDia) return false;
      return rangosSeSolapan(
        horaInicio,
        horaFin,
        normalizarHora(horario.horaInicio),
        normalizarHora(horario.horaFinal),
      );
    });
    if (solapado) {
      throw new ConflictException(
        `La franja se superpone con otra existente (${normalizarHora(solapado.horaInicio)}-${normalizarHora(solapado.horaFinal)}).`,
      );
    }

    let horario = await this.horarioRepo
      .createQueryBuilder('horario')
      .where('horario.hora_inicio = :horaInicio', { horaInicio })
      .andWhere('horario.hora_final = :horaFin', { horaFin })
      .andWhere('horario.dia_semana = :diaSemana', { diaSemana })
      .getOne();

    if (!horario) {
      horario = await this.horarioRepo.save(
        this.horarioRepo.create({
          horaInicio,
          horaFinal: horaFin,
          diaSemana,
          activo: datos.activo ?? true,
        }),
      );
    } else if (datos.activo !== undefined) {
      horario.activo = datos.activo;
      horario = await this.horarioRepo.save(horario);
    }

    const yaAsignado = await this.disponibilidadRepo.findOne({
      where: { codCancha, codHorario: horario.codHorario },
    });
    if (!yaAsignado) {
      await this.disponibilidadRepo.save(
        this.disponibilidadRepo.create({
          codCancha,
          codHorario: horario.codHorario,
        }),
      );
    }
    return horario;
  }

  // RF-6: quitar un horario de una cancha
  async quitar(codCancha: number, codHorario: number): Promise<void> {
    const disponibilidad = await this.disponibilidadRepo.findOne({
      where: { codCancha, codHorario },
    });
    if (!disponibilidad) {
      throw new NotFoundException('Esa cancha no tiene asignado ese horario');
    }
    await this.disponibilidadRepo.remove(disponibilidad);
  }

  // RF-8: consulta de disponibilidad (horarios de una cancha)
  async horariosDeCancha(codCancha: number): Promise<Horario[]> {
    const cancha = await this.canchaRepo.findOne({
      where: { codCancha },
      select: { codCancha: true },
    });
    if (!cancha) {
      throw new NotFoundException('La cancha no existe.');
    }
    const registros = await this.disponibilidadRepo.find({
      where: { codCancha },
      relations: { horario: true },
    });
    return registros
      .map((registro) => registro.horario)
      .filter((horario): horario is Horario => !!horario)
      .sort((a, b) => {
        const diaA = a.diaSemana ?? 0;
        const diaB = b.diaSemana ?? 0;
        if (diaA !== diaB) return diaA - diaB;
        return String(a.horaInicio).localeCompare(String(b.horaInicio));
      });
  }

  // RC-10: punto de integración con Reservas — dado cancha + horario,
  // confirma si esa combinación está habilitada como franja de atención
  // (esto NO valida si ya está reservada; eso lo hace el módulo de Reservas)
  async estaHabilitada(codCancha: number, codHorario: number): Promise<boolean> {
    const registro = await this.disponibilidadRepo.findOne({
      where: { codCancha, codHorario },
    });
    return !!registro;
  }
}
