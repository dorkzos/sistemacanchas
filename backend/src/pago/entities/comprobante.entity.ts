import { Column, Entity, JoinColumn, OneToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Pago } from './pago.entity';

@Entity('comprobante')
export class Comprobante {
  @PrimaryGeneratedColumn()
  id_comprobante: number;

  @OneToOne(() => Pago, (pago) => pago.comprobante, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'id_pago' })
  pago: Pago;

  @Column({ name: 'codigo_unico', type: 'varchar', length: 100, unique: true })
  codigoUnico: string;

  @Column({ name: 'fecha_emision', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  fechaEmision: Date;

  @Column({ name: 'archivo_pdf_url', type: 'varchar', length: 500, nullable: true })
  archivoPdfUrl: string | null;
}
