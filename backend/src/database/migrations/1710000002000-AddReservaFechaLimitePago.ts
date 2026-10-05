import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Cubre bases creadas con un 001_schema.sql antiguo sin fecha_limite_pago.
 * Idempotente: usa ADD COLUMN IF NOT EXISTS (igual que db/migrations/002_payment_deadline.sql).
 */
export class AddReservaFechaLimitePago1710000002000 implements MigrationInterface {
  name = 'AddReservaFechaLimitePago1710000002000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE reserva ADD COLUMN IF NOT EXISTS fecha_limite_pago timestamptz',
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_reserva_fecha_limite_pago
         ON reserva (fecha_limite_pago)
         WHERE fecha_limite_pago IS NOT NULL`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'DROP INDEX IF EXISTS idx_reserva_fecha_limite_pago',
    );
    await queryRunner.query(
      'ALTER TABLE reserva DROP COLUMN IF EXISTS fecha_limite_pago',
    );
  }
}
