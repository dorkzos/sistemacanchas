import { MigrationInterface, QueryRunner } from 'typeorm';

export class HardenPayments1710000004000 implements MigrationInterface {
  name = 'HardenPayments1710000004000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "pago" ADD COLUMN IF NOT EXISTS "idempotency_key" varchar(100)`);
    await queryRunner.query(`ALTER TABLE "pago" ADD COLUMN IF NOT EXISTS "motivo_revision" varchar(300)`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_pago_idempotency_key" ON "pago" ("idempotency_key") WHERE "idempotency_key" IS NOT NULL`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_pago_reserva_aprobado" ON "pago" ("id_reserva") WHERE "estado" = 'APROBADO'`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_pago_fecha_estado_metodo" ON "pago" ("fecha_pago" DESC, "estado", "metodo")`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "pago_auditoria" ("id" SERIAL PRIMARY KEY, "id_pago" integer NOT NULL REFERENCES "pago"("id_pago") ON DELETE RESTRICT, "usuario_id" uuid NULL, "estado_anterior" varchar(20) NULL, "estado_nuevo" varchar(20) NOT NULL, "motivo" varchar(300) NULL, "direccion_ip" varchar(64) NULL, "fecha" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_pago_auditoria_pago_fecha" ON "pago_auditoria" ("id_pago", "fecha" DESC)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "pago_auditoria"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_pago_fecha_estado_metodo"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_pago_reserva_aprobado"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_pago_idempotency_key"`);
    await queryRunner.query(`ALTER TABLE "pago" DROP COLUMN IF EXISTS "motivo_revision"`);
    await queryRunner.query(`ALTER TABLE "pago" DROP COLUMN IF EXISTS "idempotency_key"`);
  }
}
