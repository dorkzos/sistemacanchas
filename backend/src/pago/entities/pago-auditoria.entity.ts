import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Pago } from './pago.entity';

@Entity('pago_auditoria')
export class PagoAuditoria {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Pago, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'id_pago' })
  pago: Pago;

  @Column({ name: 'usuario_id', type: 'uuid', nullable: true })
  usuarioId: string | null;

  @Column({ name: 'estado_anterior', type: 'varchar', length: 20, nullable: true })
  estadoAnterior: string | null;

  @Column({ name: 'estado_nuevo', type: 'varchar', length: 20 })
  estadoNuevo: string;

  @Column({ type: 'varchar', length: 300, nullable: true })
  motivo: string | null;

  @Column({ name: 'direccion_ip', type: 'varchar', length: 64, nullable: true })
  direccionIp: string | null;

  @CreateDateColumn({ name: 'fecha', type: 'timestamptz' })
  fecha: Date;
}
