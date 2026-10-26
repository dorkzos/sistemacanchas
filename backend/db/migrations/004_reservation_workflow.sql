-- Flujo completo de reservas: codigo publico, total, comprobantes,
-- verificacion manual, constancia inmutable y horarios por dia.
-- Migracion aditiva e idempotente para bases existentes.

BEGIN;

-- ---------------------------------------------------------------------------
-- Canchas
-- ---------------------------------------------------------------------------
ALTER TABLE cancha ADD COLUMN IF NOT EXISTS descripcion varchar(500);
-- La foto de la cancha se agrego antes del modulo de reservas, pero algunas
-- bases creadas con el esquema antiguo no tienen esta columna.
ALTER TABLE cancha ADD COLUMN IF NOT EXISTS imagen_url text;
ALTER TABLE cancha ALTER COLUMN precio_hora TYPE numeric(12,2);

-- ---------------------------------------------------------------------------
-- Horarios
-- ---------------------------------------------------------------------------
ALTER TABLE horario ADD COLUMN IF NOT EXISTS dia_semana smallint;
ALTER TABLE horario ADD COLUMN IF NOT EXISTS activo boolean NOT NULL DEFAULT true;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'horario_dia_semana_valido'
  ) THEN
    ALTER TABLE horario
      ADD CONSTRAINT horario_dia_semana_valido
      CHECK (dia_semana IS NULL OR dia_semana BETWEEN 1 AND 7);
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Reserva
-- ---------------------------------------------------------------------------
ALTER TABLE reserva ADD COLUMN IF NOT EXISTS codigo varchar(50);
ALTER TABLE reserva ADD COLUMN IF NOT EXISTS fecha date;
ALTER TABLE reserva ADD COLUMN IF NOT EXISTS total numeric(12,2) NOT NULL DEFAULT 0;
ALTER TABLE reserva ADD COLUMN IF NOT EXISTS created_at timestamptz;
ALTER TABLE reserva ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- Conserva el orden historico: la fecha de alta original era fecha_reserva.
UPDATE reserva
SET created_at = COALESCE(fecha_reserva, now())
WHERE created_at IS NULL;

ALTER TABLE reserva ALTER COLUMN created_at SET DEFAULT now();
ALTER TABLE reserva ALTER COLUMN created_at SET NOT NULL;

UPDATE reserva
SET fecha = (fecha_reserva AT TIME ZONE 'America/La_Paz')::date
WHERE fecha IS NULL;

UPDATE reserva
SET codigo =
  'RES-' || to_char(COALESCE(fecha, fecha_reserva::date), 'YYYYMMDD') || '-' ||
  upper(substr(md5(id_reserva::text), 1, 6))
WHERE codigo IS NULL OR codigo = '';

UPDATE reserva r
SET total = COALESCE(
  (SELECT SUM(d.subtotal) FROM detalle_reserva d WHERE d.id_reserva = r.id_reserva),
  0
)
WHERE r.total IS NULL OR r.total = 0;

UPDATE reserva r
SET estado = CASE
  WHEN r.estado = 'CANCELADO' THEN 'CANCELADO'
  WHEN r.estado = 'RECHAZADO' THEN 'RECHAZADO'
  WHEN r.estado IN ('ACEPTADO', 'CONFIRMADA')
    OR EXISTS (
      SELECT 1 FROM pago p
      WHERE p.id_reserva = r.id_reserva AND p.estado = 'APROBADO'
    )
    THEN 'ACEPTADO'
  WHEN EXISTS (
    SELECT 1 FROM pago p
    WHERE p.id_reserva = r.id_reserva AND p.estado = 'PENDIENTE'
  )
    THEN 'PENDIENTE'
  ELSE 'PENDIENTE_PAGO'
END;

ALTER TABLE reserva ALTER COLUMN estado SET DEFAULT 'PENDIENTE_PAGO';
ALTER TABLE reserva ALTER COLUMN fecha SET NOT NULL;
ALTER TABLE reserva ALTER COLUMN codigo SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_reserva_codigo ON reserva (codigo);
CREATE INDEX IF NOT EXISTS idx_reserva_fecha_negocio ON reserva (fecha);
CREATE INDEX IF NOT EXISTS idx_reserva_estado ON reserva (estado);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'reserva_total_no_negativo'
  ) THEN
    ALTER TABLE reserva
      ADD CONSTRAINT reserva_total_no_negativo CHECK (total >= 0);
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Detalle de reserva
-- ---------------------------------------------------------------------------
ALTER TABLE detalle_reserva
  ADD COLUMN IF NOT EXISTS precio_hora numeric(12,2) NOT NULL DEFAULT 0;
ALTER TABLE detalle_reserva
  ADD COLUMN IF NOT EXISTS duracion_minutos integer NOT NULL DEFAULT 60;
ALTER TABLE detalle_reserva
  ALTER COLUMN subtotal TYPE numeric(12,2);
ALTER TABLE detalle_reserva
  ALTER COLUMN precio_hora TYPE numeric(12,2);

-- Las reservas historicas cobraban una hora sin importar la duracion real.
UPDATE detalle_reserva
SET precio_hora = subtotal,
    duracion_minutos = 60
WHERE precio_hora = 0 AND subtotal > 0;

CREATE INDEX IF NOT EXISTS idx_detalle_cancha_horario
  ON detalle_reserva (cod_cancha, hora_inicio, hora_fin);
CREATE INDEX IF NOT EXISTS idx_detalle_reserva
  ON detalle_reserva (id_reserva);

-- ---------------------------------------------------------------------------
-- Pago
-- ---------------------------------------------------------------------------
ALTER TABLE pago ADD COLUMN IF NOT EXISTS comprobante varchar(255);
ALTER TABLE pago ADD COLUMN IF NOT EXISTS observacion varchar(500);
ALTER TABLE pago ADD COLUMN IF NOT EXISTS verificado_por uuid;
ALTER TABLE pago ADD COLUMN IF NOT EXISTS verificado_en timestamptz;
ALTER TABLE pago ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE pago ADD COLUMN IF NOT EXISTS created_at timestamptz;
UPDATE pago SET created_at = fecha_pago WHERE created_at IS NULL;
ALTER TABLE pago ALTER COLUMN created_at SET DEFAULT now();
ALTER TABLE pago ALTER COLUMN created_at SET NOT NULL;
ALTER TABLE pago ALTER COLUMN monto TYPE numeric(12,2);

-- Los pagos PENDIENTES heredados de la pasarela no tienen comprobante:
-- la reserva sigue pendiente de pago, no pendiente de verificación.
UPDATE reserva r
SET estado = 'PENDIENTE_PAGO'
WHERE r.estado = 'PENDIENTE'
  AND NOT EXISTS (
    SELECT 1 FROM pago p
    WHERE p.id_reserva = r.id_reserva
      AND p.estado = 'PENDIENTE'
      AND p.comprobante IS NOT NULL
  );

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_pago_verificador'
  ) THEN
    ALTER TABLE pago
      ADD CONSTRAINT fk_pago_verificador
      FOREIGN KEY (verificado_por) REFERENCES users(id)
      ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_pago_estado ON pago (estado);

-- ---------------------------------------------------------------------------
-- Constancia inmutable de la reserva aprobada
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS constancia_reserva (
  id serial PRIMARY KEY,
  codigo varchar(60) NOT NULL UNIQUE,
  id_reserva integer NOT NULL UNIQUE REFERENCES reserva(id_reserva) ON DELETE CASCADE,
  cliente_nombre varchar(200) NOT NULL,
  cliente_correo varchar(150) NOT NULL,
  cancha_nombre varchar(100) NOT NULL,
  fecha date NOT NULL,
  hora_inicio time NOT NULL,
  hora_fin time NOT NULL,
  duracion_minutos integer NOT NULL,
  precio_hora numeric(12,2) NOT NULL,
  total numeric(12,2) NOT NULL,
  generado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT constancia_horario_valido CHECK (hora_fin > hora_inicio),
  CONSTRAINT constancia_duracion_positiva CHECK (duracion_minutos > 0),
  CONSTRAINT constancia_total_no_negativo CHECK (total >= 0)
);

-- Constancias para reservas aceptadas historicas de una sola cancha.
INSERT INTO constancia_reserva (
  codigo, id_reserva, cliente_nombre, cliente_correo, cancha_nombre,
  fecha, hora_inicio, hora_fin, duracion_minutos, precio_hora, total, generado_en
)
SELECT
  'CMP-' || to_char(r.fecha, 'YYYYMMDD') || '-' ||
    upper(substr(md5(r.id_reserva::text), 1, 6)),
  r.id_reserva,
  left(trim(concat_ws(' ', u.nombres, u.apellido_paterno, u.apellido_materno)), 200),
  left(u.correo, 150),
  left(c.nombre_cancha, 100),
  r.fecha,
  d.hora_inicio,
  d.hora_fin,
  GREATEST(1, ROUND(EXTRACT(EPOCH FROM (d.hora_fin - d.hora_inicio)) / 60)),
  d.precio_hora,
  r.total,
  COALESCE(r.created_at, r.fecha_reserva, now())
FROM reserva r
INNER JOIN users u ON u.id = r.id_usuario
INNER JOIN detalle_reserva d ON d.id_reserva = r.id_reserva
INNER JOIN cancha c ON c.cod_cancha = d.cod_cancha
WHERE r.estado = 'ACEPTADO'
  AND (SELECT COUNT(*) FROM detalle_reserva d2 WHERE d2.id_reserva = r.id_reserva) = 1
  AND NOT EXISTS (
    SELECT 1 FROM constancia_reserva cr WHERE cr.id_reserva = r.id_reserva
  )
ON CONFLICT (id_reserva) DO NOTHING;

COMMIT;
