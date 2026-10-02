-- Asigna celulares ficticios unicos a las seis cuentas sinteticas de demostracion.
-- Evita colisiones con los celulares de las cuentas originales importadas.
-- Es idempotente y no altera cuentas distintas de las seis identidades de prueba.
BEGIN;

UPDATE users SET celular = '70099991' WHERE id = '11111111-1111-4111-8111-111111111111';
UPDATE users SET celular = '70099992' WHERE id = '22222222-2222-4222-8222-222222222222';
UPDATE users SET celular = '70099993' WHERE id = '33333333-3333-4333-8333-333333333333';
UPDATE users SET celular = '70099994' WHERE id = '44444444-4444-4444-8444-444444444444';
UPDATE users SET celular = '70099995' WHERE id = '55555555-5555-4555-8555-555555555555';
UPDATE users SET celular = '70099996' WHERE id = '66666666-6666-4666-8666-666666666666';

COMMIT;
