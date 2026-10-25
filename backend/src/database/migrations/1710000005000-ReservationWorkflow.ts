import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Flujo completo del módulo de reservas:
 * - código público y fecha de negocio
 * - total y snapshots de precio
 * - comprobante subido y verificación por empleado
 * - constancia inmutable al aprobar
 * - franjas horarias por día de la semana
 *
 * Es idempotente para poder aplicarse sobre bases creadas con esquemas
 * anteriores y sobre instalaciones nuevas.
 */
export class ReservationWorkflow1710000005000 implements MigrationInterface {
  name = 'ReservationWorkflow1710000005000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // ---------------------------------------------------------------------
    // Canchas
    // ---------------------------------------------------------------------
    await queryRunner.query(
      `ALTER TABLE cancha ADD COLUMN IF NOT EXISTS descripcion varchar(500)`,
    );
    // La foto de la cancha se agrego antes del modulo de reservas, pero algunas
    // bases creadas con el esquema antiguo no tienen esta columna.
    await queryRunner.query(
      `ALTER TABLE cancha ADD COLUMN IF NOT EXISTS imagen_url text`,
    );
    await queryRunner.query(
      `ALTER TABLE cancha ALTER COLUMN precio_hora TYPE numeric(12,2)`,
    );

    // ---------------------------------------------------------------------
    // Horarios: día de la semana y activación
    // ---------------------------------------------------------------------
    await queryRunner.query(
      `ALTER TABLE horario ADD COLUMN IF NOT EXISTS dia_semana smallint`,
    );
    await queryRunner.query(
      `ALTER TABLE horario ADD COLUMN IF NOT EXISTS activo boolean NOT NULL DEFAULT true`,
    );
    await queryRunner.query(`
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
    `);

    // ---------------------------------------------------------------------
    // Reserva: código, fecha de negocio, total y marcas de tiempo
    // ---------------------------------------------------------------------
    await queryRunner.query(
      `ALTER TABLE reserva ADD COLUMN IF NOT EXISTS codigo varchar(50)`,
    );
    await queryRunner.query(
      `ALTER TABLE reserva ADD COLUMN IF NOT EXISTS fecha date`,
    );
    await queryRunner.query(
      `ALTER TABLE reserva ADD COLUMN IF NOT EXISTS total numeric(12,2) NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE reserva ADD COLUMN IF NOT EXISTS created_at timestamptz`,
    );
    await queryRunner.query(
      `ALTER TABLE reserva ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now()`,
    );
    // Conserva el orden historico: la fecha de alta original era fecha_reserva.
    await queryRunner.query(`
      UPDATE reserva
      SET created_at = COALESCE(fecha_reserva, now())
      WHERE created_at IS NULL
    `);
    await queryRunner.query(
      `ALTER TABLE reserva ALTER COLUMN created_at SET DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE reserva ALTER COLUMN created_at SET NOT NULL`,
    );

    await queryRunner.query(`
      UPDATE reserva
      SET fecha = (fecha_reserva AT TIME ZONE 'America/La_Paz')::date
      WHERE fecha IS NULL
    `);
    await queryRunner.query(`
      UPDATE reserva
      SET codigo =
        'RES-' || to_char(COALESCE(fecha, fecha_reserva::date), 'YYYYMMDD') || '-' ||
        upper(substr(md5(id_reserva::text), 1, 6))
      WHERE codigo IS NULL OR codigo = ''
    `);
    await queryRunner.query(`
      UPDATE reserva r
      SET total = COALESCE(
        (SELECT SUM(d.subtotal) FROM detalle_reserva d WHERE d.id_reserva = r.id_reserva),
        0
      )
      WHERE r.total IS NULL OR r.total = 0
    `);
    await queryRunner.query(`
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
      END
    `);
    await queryRunner.query(
      `ALTER TABLE reserva ALTER COLUMN estado SET DEFAULT 'PENDIENTE_PAGO'`,
    );
    await queryRunner.query(
      `ALTER TABLE reserva ALTER COLUMN fecha SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE reserva ALTER COLUMN codigo SET NOT NULL`,
    );
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_reserva_codigo
        ON reserva (codigo)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_reserva_fecha_negocio
        ON reserva (fecha)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_reserva_estado
        ON reserva (estado)
    `);
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'reserva_total_no_negativo'
        ) THEN
          ALTER TABLE reserva
            ADD CONSTRAINT reserva_total_no_negativo CHECK (total >= 0);
        END IF;
      END $$;
    `);

    // ---------------------------------------------------------------------
    // Detalle operativo: snapshot de precio y duración
    // ---------------------------------------------------------------------
    await queryRunner.query(
      `ALTER TABLE detalle_reserva ADD COLUMN IF NOT EXISTS precio_hora numeric(12,2) NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE detalle_reserva ADD COLUMN IF NOT EXISTS duracion_minutos integer NOT NULL DEFAULT 60`,
    );
    await queryRunner.query(
      `ALTER TABLE detalle_reserva ALTER COLUMN subtotal TYPE numeric(12,2)`,
    );
    await queryRunner.query(
      `ALTER TABLE detalle_reserva ALTER COLUMN precio_hora TYPE numeric(12,2)`,
    );
    // Las reservas históricas cobraban una hora sin importar la duración.
    await queryRunner.query(`
      UPDATE detalle_reserva
      SET precio_hora = subtotal,
          duracion_minutos = 60
      WHERE precio_hora = 0 AND subtotal > 0
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_detalle_cancha_horario
        ON detalle_reserva (cod_cancha, hora_inicio, hora_fin)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_detalle_reserva
        ON detalle_reserva (id_reserva)
    `);

    // ---------------------------------------------------------------------
    // Pago: comprobante del cliente y verificación
    // ---------------------------------------------------------------------
    await queryRunner.query(
      `ALTER TABLE pago ADD COLUMN IF NOT EXISTS comprobante varchar(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE pago ADD COLUMN IF NOT EXISTS observacion varchar(500)`,
    );
    await queryRunner.query(
      `ALTER TABLE pago ADD COLUMN IF NOT EXISTS verificado_por uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE pago ADD COLUMN IF NOT EXISTS verificado_en timestamptz`,
    );
    await queryRunner.query(
      `ALTER TABLE pago ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE pago ADD COLUMN IF NOT EXISTS created_at timestamptz`,
    );
    await queryRunner.query(
      `UPDATE pago SET created_at = fecha_pago WHERE created_at IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE pago ALTER COLUMN created_at SET DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE pago ALTER COLUMN created_at SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE pago ALTER COLUMN monto TYPE numeric(12,2)`,
    );
    // Los pagos PENDIENTES heredados de la pasarela no tienen comprobante:
    // la reserva sigue pendiente de pago, no pendiente de verificación.
    await queryRunner.query(`
      UPDATE reserva r
      SET estado = 'PENDIENTE_PAGO'
      WHERE r.estado = 'PENDIENTE'
        AND NOT EXISTS (
          SELECT 1 FROM pago p
          WHERE p.id_reserva = r.id_reserva
            AND p.estado = 'PENDIENTE'
            AND p.comprobante IS NOT NULL
        )
    `);
    await queryRunner.query(`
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
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_pago_estado ON pago (estado)
    `);

    // ---------------------------------------------------------------------
    // Constancia inmutable de la reserva aprobada
    // ---------------------------------------------------------------------
    await queryRunner.query(`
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
      )
    `);

    // Backfill de constancias para reservas aceptadas de una sola cancha.
    await queryRunner.query(`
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
      ON CONFLICT (id_reserva) DO NOTHING
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS constancia_reserva`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_pago_estado`);
    await queryRunner.query(
      `ALTER TABLE pago DROP CONSTRAINT IF EXISTS fk_pago_verificador`,
    );
    await queryRunner.query(
      `ALTER TABLE pago DROP COLUMN IF EXISTS created_at`,
    );
    await queryRunner.query(
      `ALTER TABLE pago DROP COLUMN IF EXISTS updated_at`,
    );
    await queryRunner.query(
      `ALTER TABLE pago DROP COLUMN IF EXISTS verificado_en`,
    );
    await queryRunner.query(
      `ALTER TABLE pago DROP COLUMN IF EXISTS verificado_por`,
    );
    await queryRunner.query(
      `ALTER TABLE pago DROP COLUMN IF EXISTS observacion`,
    );
    await queryRunner.query(
      `ALTER TABLE pago DROP COLUMN IF EXISTS comprobante`,
    );

    await queryRunner.query(`DROP INDEX IF EXISTS idx_detalle_reserva`);
    await queryRunner.query(
      `DROP INDEX IF EXISTS idx_detalle_cancha_horario`,
    );
    await queryRunner.query(
      `ALTER TABLE detalle_reserva DROP COLUMN IF EXISTS duracion_minutos`,
    );
    await queryRunner.query(
      `ALTER TABLE detalle_reserva DROP COLUMN IF EXISTS precio_hora`,
    );

    await queryRunner.query(
      `ALTER TABLE reserva DROP CONSTRAINT IF EXISTS reserva_total_no_negativo`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS idx_reserva_estado`);
    await queryRunner.query(
      `DROP INDEX IF EXISTS idx_reserva_fecha_negocio`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS uq_reserva_codigo`);
    await queryRunner.query(`
      UPDATE reserva SET estado = 'CONFIRMADA' WHERE estado = 'ACEPTADO'
    `);
    await queryRunner.query(`
      UPDATE reserva SET estado = 'PENDIENTE' WHERE estado = 'PENDIENTE_PAGO'
    `);
    await queryRunner.query(
      `ALTER TABLE reserva ALTER COLUMN estado SET DEFAULT 'PENDIENTE'`,
    );
    await queryRunner.query(
      `ALTER TABLE reserva DROP COLUMN IF EXISTS updated_at`,
    );
    await queryRunner.query(
      `ALTER TABLE reserva DROP COLUMN IF EXISTS created_at`,
    );
    await queryRunner.query(
      `ALTER TABLE reserva DROP COLUMN IF EXISTS total`,
    );
    await queryRunner.query(
      `ALTER TABLE reserva DROP COLUMN IF EXISTS fecha`,
    );
    await queryRunner.query(
      `ALTER TABLE reserva DROP COLUMN IF EXISTS codigo`,
    );

    await queryRunner.query(
      `ALTER TABLE horario DROP CONSTRAINT IF EXISTS horario_dia_semana_valido`,
    );
    await queryRunner.query(
      `ALTER TABLE horario DROP COLUMN IF EXISTS activo`,
    );
    await queryRunner.query(
      `ALTER TABLE horario DROP COLUMN IF EXISTS dia_semana`,
    );
    await queryRunner.query(
      `ALTER TABLE cancha DROP COLUMN IF EXISTS descripcion`,
    );
  }
}
