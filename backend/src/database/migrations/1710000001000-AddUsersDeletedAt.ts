import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUsersDeletedAt1710000001000 implements MigrationInterface {
  name = 'AddUsersDeletedAt1710000001000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "deleted_at" timestamptz',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "users" DROP COLUMN IF EXISTS "deleted_at"',
    );
  }
}
