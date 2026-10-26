import {
  ESTADOS_RESERVA_PENDIENTE_PAGO as ESTADOS_RESERVA_PENDIENTE_PAGO_RESERVA,
  EstadoReserva,
} from '../reserva/reserva.constants';

export enum PagoEstado {
  PENDIENTE = 'PENDIENTE',
  APROBADO = 'APROBADO',
  RECHAZADO = 'RECHAZADO',
  ERROR = 'ERROR',
}

export enum PagoMetodo {
  QR = 'QR',
  TRANSFERENCIA = 'TRANSFERENCIA',
  TARJETA = 'TARJETA',
}

/**
 * Estados desde los que se admite un nuevo comprobante. Se mantiene el nombre
 * histórico para no romper imports existentes.
 */
export const ESTADOS_RESERVA_PENDIENTE_PAGO: EstadoReserva[] =
  ESTADOS_RESERVA_PENDIENTE_PAGO_RESERVA;
