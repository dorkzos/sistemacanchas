-- Añade vencimiento al pago sin alterar filas existentes.
-- Las reservas antiguas mantienen NULL porque no se conserva su instante de creación.
ALTER TABLE reserva
  ADD COLUMN IF NOT EXISTS fecha_limite_pago timestamptz;

CREATE INDEX IF NOT EXISTS idx_reserva_fecha_limite_pago
  ON reserva (fecha_limite_pago)
  WHERE fecha_limite_pago IS NOT NULL;

COMMENT ON COLUMN reserva.fecha_limite_pago IS
  'Instante hasta el que se puede pagar la reserva; NULL en filas legadas sin fecha verificable.';
