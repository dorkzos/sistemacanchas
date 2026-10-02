import { Entity, PrimaryGeneratedColumn, Column, OneToMany, ManyToOne, JoinColumn } from 'typeorm';
import { IsDateString, IsOptional, IsString } from 'class-validator';
import { DetalleReserva } from '../../detalle_reserva/entities/detalle_reserva.entity';
import { User} from '../../users/entities/user.entity';
import { Pago } from '../../pago/entities/pago.entity';

@Entity('reserva')
export class Reserva {
  @PrimaryGeneratedColumn()
  id_reserva: number;

  @IsOptional()
  @IsDateString()
  @Column({ type: 'timestamp', nullable: true })
  fecha_reserva: string;

  @IsOptional()
  @IsString()
  @Column({ type: 'varchar', default: 'PENDIENTE' })
  estado: string;

  @Column({ name: 'fecha_limite_pago', type: 'timestamptz', nullable: true })
  fecha_limite_pago: Date | null;

  @OneToMany(() => DetalleReserva, (detalleReserva) => detalleReserva.reserva)
  detalles: DetalleReserva[];

  @ManyToOne(() => User)
  @JoinColumn({ name: 'id_usuario' })
  usuario: User;

  @OneToMany(() => Pago, (pago) => pago.reserva)
  pagos: Pago[];
}
