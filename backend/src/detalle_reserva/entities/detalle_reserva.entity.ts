import { Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Column } from 'typeorm';
import { Cancha } from '../../cancha/cancha.entity';
import { numericTransformer } from '../../database/numeric.transformer';
import { Reserva } from '../../reserva/entities/reserva.entity';

@Entity('detalle_reserva')
export class DetalleReserva {
  @PrimaryGeneratedColumn()
  id_detalle: number;

  @Column({ type: 'time' })
  hora_inicio: string;

  @Column({ type: 'time' })
  hora_fin: string;

  @ManyToOne(() => Reserva, (reserva) => reserva.detalles)
  @JoinColumn({ name: 'id_reserva' })
  reserva: Reserva;

  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
    transformer: numericTransformer,
  })
  subtotal: number;

  /** Precio por hora congelado al crear la reserva. */
  @Column({
    name: 'precio_hora',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
    transformer: numericTransformer,
  })
  precioHora: number;

  @Column({ name: 'duracion_minutos', type: 'integer', default: 60 })
  duracionMinutos: number;

  //pendnte para implementar con el modulo de  canchas
  @ManyToOne(() => Cancha, (cancha) => cancha.detalles)
  @JoinColumn({ name: 'cod_cancha' })
  cancha: Cancha;
}
