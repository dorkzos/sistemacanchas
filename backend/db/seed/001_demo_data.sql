-- Datos de demostración para desarrollo y capturas de evidencia.
-- No se ejecuta automáticamente con el esquema base ni debe usarse en producción.
-- Credenciales de prueba: admin@canchas.local / Demo1234!

DO $$
DECLARE
  v_admin uuid := '11111111-1111-4111-8111-111111111111';
  v_empleado uuid := '22222222-2222-4222-8222-222222222222';
  v_cliente uuid := '33333333-3333-4333-8333-333333333333';
  v_admin_2 uuid := '44444444-4444-4444-8444-444444444444';
  v_empleado_2 uuid := '55555555-5555-4555-8555-555555555555';
  v_cliente_2 uuid := '66666666-6666-4666-8666-666666666666';
  v_cancha_1 integer;
  v_cancha_2 integer;
  v_horario_1 integer;
  v_horario_2 integer;
  v_reserva_1 integer;
  v_reserva_2 integer;
  v_pago_1 integer;
BEGIN
  INSERT INTO users (id, nombres, apellido_paterno, apellido_materno, fecha_nacimiento, correo, celular, password_hash, rol, estado, correo_verificado)
  VALUES
    (v_admin, 'Administrador', 'Demo', 'Sistema', '1985-04-12', 'admin@canchas.local', '70000001', '$2b$10$GDDG5knBs0jkftQSNJoZkOERn3k6teVCcCunX3OnywvAv09ZJaFc.', 'ADMINISTRADOR', 'Activo', true),
    (v_empleado, 'Empleado', 'Demo', 'Sistema', '1990-08-20', 'empleado@canchas.local', '70000002', '$2b$10$GDDG5knBs0jkftQSNJoZkOERn3k6teVCcCunX3OnywvAv09ZJaFc.', 'EMPLEADO', 'Activo', true),
    (v_cliente, 'Cliente', 'Demo', 'Sistema', '1998-02-15', 'cliente@canchas.local', '70000003', '$2b$10$GDDG5knBs0jkftQSNJoZkOERn3k6teVCcCunX3OnywvAv09ZJaFc.', 'CLIENTE', 'Activo', true),
    (v_admin_2, 'Laura', 'Administradora', 'Analítica', '1987-03-14', 'admin.analitica@canchas.local', '70000004', '$2b$10$GDDG5knBs0jkftQSNJoZkOERn3k6teVCcCunX3OnywvAv09ZJaFc.', 'ADMINISTRADOR', 'Activo', true),
    (v_empleado_2, 'Mateo', 'Cancha', 'Operaciones', '1993-07-09', 'empleado.demo2@canchas.local', '70000005', '$2b$10$GDDG5knBs0jkftQSNJoZkOERn3k6teVCcCunX3OnywvAv09ZJaFc.', 'EMPLEADO', 'Activo', true),
    (v_cliente_2, 'Valeria', 'Partido', 'Demo', '1999-11-22', 'cliente.demo2@canchas.local', '70000006', '$2b$10$GDDG5knBs0jkftQSNJoZkOERn3k6teVCcCunX3OnywvAv09ZJaFc.', 'CLIENTE', 'Activo', true)
  ON CONFLICT DO NOTHING;

  INSERT INTO tipo_cancha (nombre_tipo) VALUES ('Fútbol'), ('Básquetbol'), ('Vóleibol')
  ON CONFLICT (nombre_tipo) DO NOTHING;

  INSERT INTO cancha (nombre_cancha, tipo_cancha, tipo_suelo, precio_hora, cubierta, estado)
  VALUES
    ('Cancha Fútbol 1', 'Fútbol', 'Césped sintético', 120.00, 'NO', 'Disponible'),
    ('Cancha Básquet 1', 'Básquetbol', 'Parquet', 85.00, 'SI', 'Disponible'),
    ('Cancha Vóleibol 1', 'Vóleibol', 'Cemento', 70.00, 'NO', 'Disponible')
  ON CONFLICT (nombre_cancha) DO NOTHING;

  SELECT cod_cancha INTO v_cancha_1 FROM cancha WHERE nombre_cancha = 'Cancha Fútbol 1';
  SELECT cod_cancha INTO v_cancha_2 FROM cancha WHERE nombre_cancha = 'Cancha Básquet 1';

  INSERT INTO horario (hora_inicio, hora_final)
  SELECT time '08:00', time '09:00'
  WHERE NOT EXISTS (SELECT 1 FROM horario WHERE hora_inicio = time '08:00' AND hora_final = time '09:00');
  INSERT INTO horario (hora_inicio, hora_final)
  SELECT time '09:00', time '10:00'
  WHERE NOT EXISTS (SELECT 1 FROM horario WHERE hora_inicio = time '09:00' AND hora_final = time '10:00');
  SELECT cod_horario INTO v_horario_1 FROM horario WHERE hora_inicio = time '08:00' AND hora_final = time '09:00' LIMIT 1;
  SELECT cod_horario INTO v_horario_2 FROM horario WHERE hora_inicio = time '09:00' AND hora_final = time '10:00' LIMIT 1;

  INSERT INTO disponibilidad (cod_cancha, cod_horario) VALUES
    (v_cancha_1, v_horario_1), (v_cancha_1, v_horario_2),
    (v_cancha_2, v_horario_1), (v_cancha_2, v_horario_2)
  ON CONFLICT DO NOTHING;

  IF NOT EXISTS (SELECT 1 FROM reserva WHERE id_usuario = v_cliente AND fecha_reserva::date = date '2026-09-24') THEN
    INSERT INTO reserva (id_usuario, fecha_reserva, estado)
    VALUES (v_cliente, timestamptz '2026-09-24 08:00:00-04', 'CONFIRMADA')
    RETURNING id_reserva INTO v_reserva_1;
  ELSE
    SELECT id_reserva INTO v_reserva_1 FROM reserva WHERE id_usuario = v_cliente AND fecha_reserva::date = date '2026-09-24' ORDER BY id_reserva LIMIT 1;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM reserva WHERE id_usuario = v_cliente AND fecha_reserva::date = date '2026-09-25') THEN
    INSERT INTO reserva (id_usuario, fecha_reserva, estado)
    VALUES (v_cliente, timestamptz '2026-09-25 09:00:00-04', 'PENDIENTE')
    RETURNING id_reserva INTO v_reserva_2;
  ELSE
    SELECT id_reserva INTO v_reserva_2 FROM reserva WHERE id_usuario = v_cliente AND fecha_reserva::date = date '2026-09-25' ORDER BY id_reserva LIMIT 1;
  END IF;

  INSERT INTO detalle_reserva (id_reserva, cod_cancha, hora_inicio, hora_fin, subtotal)
  SELECT v_reserva_1, v_cancha_1, time '08:00', time '09:00', 120.00
  WHERE NOT EXISTS (SELECT 1 FROM detalle_reserva WHERE id_reserva = v_reserva_1 AND cod_cancha = v_cancha_1 AND hora_inicio = time '08:00');
  INSERT INTO detalle_reserva (id_reserva, cod_cancha, hora_inicio, hora_fin, subtotal)
  SELECT v_reserva_2, v_cancha_2, time '09:00', time '10:00', 85.00
  WHERE NOT EXISTS (SELECT 1 FROM detalle_reserva WHERE id_reserva = v_reserva_2 AND cod_cancha = v_cancha_2 AND hora_inicio = time '09:00');

  IF NOT EXISTS (SELECT 1 FROM pago WHERE id_reserva = v_reserva_1) THEN
    INSERT INTO pago (id_reserva, monto, metodo, referencia_pago, estado)
    VALUES (v_reserva_1, 120.00, 'QR', 'DEMO-QR-0001', 'APROBADO')
    RETURNING id_pago INTO v_pago_1;
    INSERT INTO comprobante (id_pago, codigo_unico, archivo_pdf_url)
    VALUES (v_pago_1, 'COMP-DEMO-0001', '/comprobantes/demo-0001.pdf');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM evento WHERE id_administrador = v_admin AND nombre = 'Torneo de inauguración') THEN
    INSERT INTO evento (id_administrador, nombre, descripcion, tipo_evento, fecha_inicio, fecha_fin, hora_inicio, hora_fin, estado)
    VALUES (v_admin, 'Torneo de inauguración', 'Evento de demostración para validar la gestión de eventos.', 'Torneo', '2026-09-26', '2026-09-26', '10:00', '14:00', 'PROGRAMADO')
    RETURNING id_evento INTO STRICT v_pago_1;
    INSERT INTO evento_cancha (id_evento, cod_cancha) VALUES (v_pago_1, v_cancha_1), (v_pago_1, v_cancha_2)
    ON CONFLICT DO NOTHING;
  END IF;

  INSERT INTO notificacion (id_usuario, tipo, mensaje, leida)
  SELECT v_cliente, 'RESERVA', 'Tu reserva de Cancha Fútbol 1 fue confirmada.', false
  WHERE NOT EXISTS (SELECT 1 FROM notificacion WHERE id_usuario = v_cliente AND mensaje = 'Tu reserva de Cancha Fútbol 1 fue confirmada.');
END $$;

