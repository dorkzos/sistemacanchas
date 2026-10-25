import {
  Column,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { numericTransformer } from '../../database/numeric.transformer';
import { Reserva } from './reserva.entity';

/**
 * Foto inmutable de la reserva al momento de aprobar el pago.
 *
 * No reemplaza a detalle_reserva (que son las líneas operativas de la
 * reserva). Esta tabla conserva los datos que deben permanecer aunque luego
 * cambie el nombre, precio o estado de la cancha.
 */
@Entity('constancia_reserva')
export class ConstanciaReserva {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 60, unique: true })
  codigo: string;

  @OneToOne(() => Reserva, (reserva) => reserva.constancia, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'id_reserva' })
  reserva: Reserva;

  @Column({ name: 'cliente_nombre', type: 'varchar', length: 200 })
  clienteNombre: string;

  @Column({ name: 'cliente_correo', type: 'varchar', length: 150 })
  clienteCorreo: string;

  @Column({ name: 'cancha_nombre', type: 'varchar', length: 100 })
  canchaNombre: string;

  @Column({ type: 'date' })
  fecha: string;

  @Column({ name: 'hora_inicio', type: 'time' })
  horaInicio: string;

  @Column({ name: 'hora_fin', type: 'time' })
  horaFin: string;

  @Column({ name: 'duracion_minutos', type: 'integer' })
  duracionMinutos: number;

  @Column({
    name: 'precio_hora',
    type: 'decimal',
    precision: 12,
    scale: 2,
    transformer: numericTransformer,
  })
  precioHora: number;

  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
    transformer: numericTransformer,
  })
  total: number;

  @Column({
    name: 'generado_en',
    type: 'timestamptz',
    default: () => 'CURRENT_TIMESTAMP',
  })
  generadoEn: Date;
}
