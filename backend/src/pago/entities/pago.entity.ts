import { Column, Entity, JoinColumn, ManyToOne, OneToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Reserva } from '../../reserva/entities/reserva.entity';
import { Comprobante } from './comprobante.entity';

@Entity('pago')
export class Pago {
  @PrimaryGeneratedColumn()
  id_pago: number;

  @ManyToOne(() => Reserva, (reserva) => reserva.pagos, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'id_reserva' })
  reserva: Reserva;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  monto: number;

  @Column({ type: 'varchar', length: 30 })
  metodo: string;

  @Column({ name: 'referencia_pago', type: 'varchar', length: 150, nullable: true })
  referenciaPago: string | null;

  @Column({ name: 'fecha_pago', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  fechaPago: Date;

  @Column({ type: 'varchar', length: 20, default: 'PENDIENTE' })
  estado: string;

  @Column({ name: 'idempotency_key', type: 'varchar', length: 100, nullable: true, unique: true })
  idempotencyKey: string | null;

  @Column({ name: 'motivo_revision', type: 'varchar', length: 300, nullable: true })
  motivoRevision: string | null;

  @OneToOne(() => Comprobante, (comprobante) => comprobante.pago)
  comprobante: Comprobante;
}
