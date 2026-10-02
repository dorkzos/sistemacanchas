import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1710000000000 implements MigrationInterface {
  name = 'InitialSchema1710000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    const schemaPath = join(process.cwd(), 'db', 'init', '001_schema.sql');
    const schema = readFileSync(schemaPath, 'utf8');
    await queryRunner.query(schema);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS notificacion, evento_cancha, evento, comprobante, pago, detalle_reserva, reserva, disponibilidad, horario, cancha, tipo_cancha, users CASCADE');
    await queryRunner.query('DROP TYPE IF EXISTS users_rol_enum');
  }
}
