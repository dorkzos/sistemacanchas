-- Migración aditiva e idempotente: conserva todos los usuarios existentes.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
