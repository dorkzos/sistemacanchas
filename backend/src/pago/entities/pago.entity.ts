import { Exclude, Expose } from 'class-transformer';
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
import { rutaPublicaApi } from '../../config/api-prefix';
import { numericTransformer } from '../../database/numeric.transformer';
import { Reserva } from '../../reserva/entities/reserva.entity';
import { User } from '../../users/entities/user.entity';
import { Comprobante } from './comprobante.entity';

@Entity('pago')
export class Pago {
  @PrimaryGeneratedColumn()
  id_pago: number;

  @ManyToOne(() => Reserva, (reserva) => reserva.pagos, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'id_reserva' })
  reserva: Reserva;

  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
    transformer: numericTransformer,
  })
  monto: number;

  @Column({ type: 'varchar', length: 30 })
  metodo: string;

  @Column({
    name: 'referencia_pago',
    type: 'varchar',
    length: 150,
    nullable: true,
  })
  referenciaPago: string | null;

  @Column({
    name: 'fecha_pago',
    type: 'timestamptz',
    default: () => 'CURRENT_TIMESTAMP',
  })
  fechaPago: Date;

  /** Fecha de alta del intento de pago; no cambia al verificarlo. */
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ type: 'varchar', length: 20, default: 'PENDIENTE' })
  estado: string;

  @Column({ name: 'idempotency_key', type: 'varchar', length: 100, nullable: true, unique: true })
  idempotencyKey: string | null;

  @Column({ name: 'motivo_revision', type: 'varchar', length: 300, nullable: true })
  motivoRevision: string | null;

  /**
   * Nombre del archivo subido por el cliente (comprobante de transferencia).
   * El comprobante emitido por el sistema sigue viviendo en la tabla
   * comprobante; no se mezclan ambos conceptos.
   *
   * @Exclude evita que las respuestas heredadas que devuelven la entidad
   * completa revelen el nombre físico del archivo. El acceso autorizado se
   * realiza mediante /pagos/:id/comprobante-archivo.
   */
  @Exclude()
  @Column({ name: 'comprobante', type: 'varchar', length: 255, nullable: true })
  comprobanteArchivo: string | null;

  /** Indicador seguro para clientes heredados que listan entidades Pago. */
  @Expose()
  get comprobanteDisponible(): boolean {
    return Boolean(this.comprobanteArchivo);
  }

  /** URL autorizada para abrir el comprobante sin revelar el nombre físico. */
  @Expose()
  get comprobanteUrl(): string | null {
    if (!this.comprobanteArchivo) return null;
    return rutaPublicaApi(`/pagos/${this.id_pago}/comprobante-archivo`);
  }

  @Column({ type: 'varchar', length: 500, nullable: true })
  observacion: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'verificado_por' })
  verificadoPor: User | null;

  @Column({
    name: 'verificado_en',
    type: 'timestamptz',
    nullable: true,
  })
  verificadoEn: Date | null;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @OneToOne(() => Comprobante, (comprobante) => comprobante.pago)
  comprobante: Comprobante;
}
