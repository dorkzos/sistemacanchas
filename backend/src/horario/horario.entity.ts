import { Entity, PrimaryGeneratedColumn, Column, OneToMany } from 'typeorm';
import { Disponibilidad } from '../disponibilidad/disponibilidad.entity';

@Entity({ name: 'horario' })
export class Horario {
  @PrimaryGeneratedColumn({ name: 'cod_horario' })
  codHorario: number;

  @Column({ name: 'hora_inicio', type: 'time' })
  horaInicio: string;

  @Column({ name: 'hora_final', type: 'time' })
  horaFinal: string;

  /**
   * 1 = lunes ... 7 = domingo. NULL significa que la franja es heredada y
   * aplica a todos los días (compatibilidad con datos anteriores).
   */
  @Column({ name: 'dia_semana', type: 'smallint', nullable: true })
  diaSemana: number | null;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @OneToMany(() => Disponibilidad, (disponibilidad) => disponibilidad.horario)
  disponibilidades: Disponibilidad[];
}
