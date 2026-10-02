-- Cuentas ficticias adicionales para bases que ya ejecutaron 001_demo_data.sql.
-- Uso exclusivo en desarrollo/pruebas. No incluye identidades del volcado original.
INSERT INTO users (
  id, nombres, apellido_paterno, apellido_materno, fecha_nacimiento, correo,
  celular, password_hash, rol, estado, correo_verificado
)
VALUES
  ('44444444-4444-4444-8444-444444444444', 'Laura', 'Administradora', 'Analítica', '1987-03-14', 'admin.analitica@canchas.local', '70000004', '$2b$10$GDDG5knBs0jkftQSNJoZkOERn3k6teVCcCunX3OnywvAv09ZJaFc.', 'ADMINISTRADOR', 'Activo', true),
  ('55555555-5555-4555-8555-555555555555', 'Mateo', 'Cancha', 'Operaciones', '1993-07-09', 'empleado.demo2@canchas.local', '70000005', '$2b$10$GDDG5knBs0jkftQSNJoZkOERn3k6teVCcCunX3OnywvAv09ZJaFc.', 'EMPLEADO', 'Activo', true),
  ('66666666-6666-4666-8666-666666666666', 'Valeria', 'Partido', 'Demo', '1999-11-22', 'cliente.demo2@canchas.local', '70000006', '$2b$10$GDDG5knBs0jkftQSNJoZkOERn3k6teVCcCunX3OnywvAv09ZJaFc.', 'CLIENTE', 'Activo', true)
ON CONFLICT DO NOTHING;
