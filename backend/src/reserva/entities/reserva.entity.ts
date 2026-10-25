import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { IsDateString, IsOptional, IsString } from 'class-validator';
import { DetalleReserva } from '../../detalle_reserva/entities/detalle_reserva.entity';
import { User } from '../../users/entities/user.entity';
import { Pago } from '../../pago/entities/pago.entity';
import { numericTransformer } from '../../database/numeric.transformer';
import { ConstanciaReserva } from './constancia-reserva.entity';

@Entity('reserva')
export class Reserva {
  @PrimaryGeneratedColumn()
  id_reserva: number;

  /** Código público; no revela el identificador interno. */
  @Column({ type: 'varchar', length: 50, unique: true })
  codigo: string;

  /**
   * Fecha de negocio de la reserva (YYYY-MM-DD). Se consulta en todas las
   * reglas nuevas; fecha_reserva se conserva por compatibilidad.
   */
  @Column({ type: 'date' })
  fecha: string;

  @IsOptional()
  @IsDateString()
  @Column({ type: 'timestamptz', nullable: false })
  fecha_reserva: string;

  @IsOptional()
  @IsString()
  @Column({ type: 'varchar', length: 30, default: 'PENDIENTE_PAGO' })
  estado: string;

  @Column({ name: 'fecha_limite_pago', type: 'timestamptz', nullable: true })
  fecha_limite_pago: Date | null;

  /** Suma de los subtotales de todas las líneas de la reserva. */
  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
    transformer: numericTransformer,
  })
  total: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updated_at: Date;

  @OneToMany(() => DetalleReserva, (detalleReserva) => detalleReserva.reserva)
  detalles: DetalleReserva[];

  @ManyToOne(() => User)
  @JoinColumn({ name: 'id_usuario' })
  usuario: User;

  @OneToMany(() => Pago, (pago) => pago.reserva)
  pagos: Pago[];

  /** Constancia inmutable generada al aprobar el pago. */
  @OneToOne(() => ConstanciaReserva, (constancia) => constancia.reserva)
  constancia: ConstanciaReserva | null;
}
