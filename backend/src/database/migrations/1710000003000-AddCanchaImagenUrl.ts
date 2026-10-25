import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddCanchaImagenUrl1710000003000 implements MigrationInterface {
  name = 'AddCanchaImagenUrl1710000003000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "cancha" ADD COLUMN IF NOT EXISTS "imagen_url" text`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "cancha" DROP COLUMN IF EXISTS "imagen_url"`,
    );
  }
}
