import { Column, Entity, JoinColumn, JoinTable, ManyToMany, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Cancha } from '../../cancha/cancha.entity';
import { EstadoEvento } from '../estado-evento.enum';

@Entity('evento')
export class Evento {
  @PrimaryGeneratedColumn()
  id_evento: number;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'id_administrador' })
  administrador: User;

  @Column({ type: 'varchar', length: 150 })
  nombre: string;

  @Column({ type: 'text', nullable: true })
  descripcion: string | null;

  @Column({ name: 'tipo_evento', type: 'varchar', length: 100 })
  tipoEvento: string;

  @Column({ name: 'fecha_inicio', type: 'date' })
  fechaInicio: string;

  @Column({ name: 'fecha_fin', type: 'date' })
  fechaFin: string;

  @Column({ name: 'hora_inicio', type: 'time' })
  horaInicio: string;

  @Column({ name: 'hora_fin', type: 'time' })
  horaFin: string;

  @Column({ type: 'varchar', length: 30, default: EstadoEvento.PROGRAMADO })
  estado: EstadoEvento;

  @ManyToMany(() => Cancha)
  @JoinTable({
    name: 'evento_cancha',
    joinColumn: { name: 'id_evento', referencedColumnName: 'id_evento' },
    inverseJoinColumn: { name: 'cod_cancha', referencedColumnName: 'codCancha' },
  })
  canchas: Cancha[];
}
