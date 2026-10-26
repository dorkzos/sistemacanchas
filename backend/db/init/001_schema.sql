CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'users_rol_enum') THEN
    CREATE TYPE users_rol_enum AS ENUM ('ADMINISTRADOR', 'EMPLEADO', 'CLIENTE');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombres varchar(100) NOT NULL,
  apellido_paterno varchar(100) NOT NULL,
  apellido_materno varchar(100) NOT NULL,
  fecha_nacimiento date NOT NULL,
  correo varchar(150) NOT NULL UNIQUE,
  celular varchar(20) NOT NULL UNIQUE,
  password_hash varchar(255) NOT NULL,
  rol users_rol_enum NOT NULL DEFAULT 'CLIENTE',
  estado varchar(20) NOT NULL DEFAULT 'Activo',
  correo_verificado boolean NOT NULL DEFAULT false,
  verificacion_hash varchar(255),
  verificacion_expira timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS tipo_cancha (
  id_tipo serial PRIMARY KEY,
  nombre_tipo varchar(50) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS cancha (
  cod_cancha serial PRIMARY KEY,
  nombre_cancha varchar(100) NOT NULL UNIQUE,
  descripcion varchar(500),
  tipo_cancha varchar(50) NOT NULL,
  tipo_suelo varchar(50) NOT NULL,
  precio_hora numeric(10,2) NOT NULL CHECK (precio_hora >= 0),
  cubierta varchar(2) CHECK (cubierta IN ('SI', 'NO') OR cubierta IS NULL),
  estado varchar(30) NOT NULL DEFAULT 'Disponible',
  imagen_url text
);

CREATE TABLE IF NOT EXISTS horario (
  cod_horario serial PRIMARY KEY,
  hora_inicio time NOT NULL,
  hora_final time NOT NULL,
  CONSTRAINT horario_rango_valido CHECK (hora_final > hora_inicio)
);

CREATE TABLE IF NOT EXISTS disponibilidad (
  cod_cancha integer NOT NULL REFERENCES cancha(cod_cancha) ON DELETE CASCADE,
  cod_horario integer NOT NULL REFERENCES horario(cod_horario) ON DELETE CASCADE,
  PRIMARY KEY (cod_cancha, cod_horario)
);

CREATE TABLE IF NOT EXISTS reserva (
  id_reserva serial PRIMARY KEY,
  id_usuario uuid NOT NULL REFERENCES users(id),
  fecha_reserva timestamptz NOT NULL DEFAULT now(),
  fecha_limite_pago timestamptz,
  estado varchar(30) NOT NULL DEFAULT 'PENDIENTE'
);

CREATE TABLE IF NOT EXISTS detalle_reserva (
  id_detalle serial PRIMARY KEY,
  id_reserva integer NOT NULL REFERENCES reserva(id_reserva) ON DELETE CASCADE,
  cod_cancha integer NOT NULL REFERENCES cancha(cod_cancha),
  hora_inicio time NOT NULL,
  hora_fin time NOT NULL,
  subtotal numeric(10,2) NOT NULL CHECK (subtotal >= 0),
  CONSTRAINT detalle_rango_valido CHECK (hora_fin > hora_inicio)
);

CREATE TABLE IF NOT EXISTS pago (
  id_pago serial PRIMARY KEY,
  id_reserva integer NOT NULL REFERENCES reserva(id_reserva),
  monto numeric(10,2) NOT NULL CHECK (monto >= 0),
  metodo varchar(30) NOT NULL,
  referencia_pago varchar(150),
  fecha_pago timestamptz NOT NULL DEFAULT now(),
  estado varchar(20) NOT NULL DEFAULT 'PENDIENTE'
);

CREATE TABLE IF NOT EXISTS comprobante (
  id_comprobante serial PRIMARY KEY,
  id_pago integer NOT NULL UNIQUE REFERENCES pago(id_pago) ON DELETE CASCADE,
  codigo_unico varchar(100) NOT NULL UNIQUE,
  fecha_emision timestamptz NOT NULL DEFAULT now(),
  archivo_pdf_url varchar(500)
);

CREATE TABLE IF NOT EXISTS evento (
  id_evento serial PRIMARY KEY,
  id_administrador uuid NOT NULL REFERENCES users(id),
  nombre varchar(150) NOT NULL,
  descripcion text,
  tipo_evento varchar(100) NOT NULL,
  fecha_inicio date NOT NULL,
  fecha_fin date NOT NULL,
  hora_inicio time NOT NULL,
  hora_fin time NOT NULL,
  estado varchar(30) NOT NULL DEFAULT 'PROGRAMADO',
  CONSTRAINT evento_fechas_validas CHECK (fecha_fin >= fecha_inicio),
  CONSTRAINT evento_horas_validas CHECK (hora_fin > hora_inicio)
);

CREATE TABLE IF NOT EXISTS evento_cancha (
  id_evento integer NOT NULL REFERENCES evento(id_evento) ON DELETE CASCADE,
  cod_cancha integer NOT NULL REFERENCES cancha(cod_cancha) ON DELETE CASCADE,
  PRIMARY KEY (id_evento, cod_cancha)
);

CREATE TABLE IF NOT EXISTS notificacion (
  id_notificacion bigserial PRIMARY KEY,
  id_usuario uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tipo varchar(50) NOT NULL,
  mensaje varchar(500) NOT NULL,
  leida boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reserva_fecha ON reserva(fecha_reserva);
CREATE INDEX IF NOT EXISTS idx_reserva_usuario ON reserva(id_usuario);
CREATE INDEX IF NOT EXISTS idx_reserva_fecha_limite_pago ON reserva(fecha_limite_pago) WHERE fecha_limite_pago IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_detalle_cancha ON detalle_reserva(cod_cancha);
CREATE INDEX IF NOT EXISTS idx_pago_fecha ON pago(fecha_pago);
CREATE INDEX IF NOT EXISTS idx_pago_reserva ON pago(id_reserva);
CREATE INDEX IF NOT EXISTS idx_evento_fechas ON evento(fecha_inicio, fecha_fin);
CREATE INDEX IF NOT EXISTS idx_notificacion_usuario ON notificacion(id_usuario, leida);
