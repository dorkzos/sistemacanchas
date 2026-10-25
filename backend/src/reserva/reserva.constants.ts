import { UserRole } from '../users/entities/user.entity';

/**
 * Estados del ciclo de vida de una reserva.
 *
 * El sistema anterior usaba PENDIENTE/CONFIRMADA. La migración convierte esas
 * filas a PENDIENTE_PAGO/ACEPTADO, pero se siguen tolerando los valores
 * heredados en lecturas para no romper clientes antiguos.
 */
export enum EstadoReserva {
  PENDIENTE_PAGO = 'PENDIENTE_PAGO',
  PENDIENTE = 'PENDIENTE',
  ACEPTADO = 'ACEPTADO',
  RECHAZADO = 'RECHAZADO',
  CANCELADO = 'CANCELADO',
  /** Valor heredado; se normaliza a ACEPTADO. */
  CONFIRMADA = 'CONFIRMADA',
}

/** Estados que bloquean la franja horaria de una cancha. */
export const ESTADOS_RESERVA_OCUPAN: EstadoReserva[] = [
  EstadoReserva.PENDIENTE_PAGO,
  EstadoReserva.PENDIENTE,
  EstadoReserva.ACEPTADO,
  EstadoReserva.CONFIRMADA,
];

/** Estados desde los que el cliente todavía puede cancelar. */
export const ESTADOS_RESERVA_CANCELABLES: EstadoReserva[] = [
  EstadoReserva.PENDIENTE_PAGO,
  EstadoReserva.PENDIENTE,
  EstadoReserva.RECHAZADO,
];

/** Una reserva aún no pagada. El comprobante subido pasa a PENDIENTE. */
export const ESTADOS_RESERVA_PENDIENTE_PAGO: EstadoReserva[] = [
  EstadoReserva.PENDIENTE_PAGO,
  EstadoReserva.RECHAZADO,
];

/** Estados que ya no admiten un nuevo comprobante. */
export const ESTADOS_RESERVA_FINALES: EstadoReserva[] = [
  EstadoReserva.ACEPTADO,
  EstadoReserva.CONFIRMADA,
  EstadoReserva.CANCELADO,
];

export const ESTADOS_RESERVA = Object.values(EstadoReserva);

export function normalizarEstadoReserva(estado: string | null | undefined): EstadoReserva {
  if (estado === EstadoReserva.CONFIRMADA) return EstadoReserva.ACEPTADO;
  if (estado === EstadoReserva.ACEPTADO) return EstadoReserva.ACEPTADO;
  if (estado === EstadoReserva.PENDIENTE) return EstadoReserva.PENDIENTE;
  if (estado === EstadoReserva.PENDIENTE_PAGO) return EstadoReserva.PENDIENTE_PAGO;
  if (estado === EstadoReserva.RECHAZADO) return EstadoReserva.RECHAZADO;
  if (estado === EstadoReserva.CANCELADO) return EstadoReserva.CANCELADO;
  return EstadoReserva.PENDIENTE_PAGO;
}

export function esEstadoAceptado(estado: string | null | undefined): boolean {
  return normalizarEstadoReserva(estado) === EstadoReserva.ACEPTADO;
}

export function esStaff(rol: string | null | undefined): boolean {
  return rol === UserRole.ADMINISTRADOR || rol === UserRole.EMPLEADO;
}

export function esEstadoCancelable(estado: string | null | undefined): boolean {
  return ESTADOS_RESERVA_CANCELABLES.includes(normalizarEstadoReserva(estado));
}
