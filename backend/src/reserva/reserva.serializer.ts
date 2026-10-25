import type { Cancha } from '../cancha/cancha.entity';
import { rutaPublicaApi } from '../config/api-prefix';
import type { DetalleReserva } from '../detalle_reserva/entities/detalle_reserva.entity';
import type { Pago } from '../pago/entities/pago.entity';
import type { User } from '../users/entities/user.entity';
import type { ConstanciaReserva } from './entities/constancia-reserva.entity';
import type { Reserva } from './entities/reserva.entity';
import {
  EstadoReserva,
  normalizarEstadoReserva,
} from './reserva.constants';
import {
  calcularDuracionMinutos,
  fechaDesdeValor,
  normalizarHora,
  redondear2,
} from './reserva.utils';

function numero(valor: unknown): number {
  const convertido = Number(valor);
  return Number.isFinite(convertido) ? convertido : 0;
}

function iso(valor: Date | string | null | undefined): string | null {
  if (!valor) return null;
  const fecha = valor instanceof Date ? valor : new Date(valor);
  return Number.isNaN(fecha.getTime()) ? null : fecha.toISOString();
}

function nombreUsuario(usuario?: User | null): string {
  if (!usuario) return '';
  return [usuario.nombres, usuario.apellido_paterno, usuario.apellido_materno]
    .filter(Boolean)
    .join(' ')
    .trim();
}

export function serializarCancha(cancha?: Cancha | null) {
  if (!cancha) return null;
  return {
    id: cancha.codCancha,
    nombre: cancha.nombreCancha,
    descripcion: cancha.descripcion ?? null,
    tipo: cancha.tipoCancha,
    superficie: cancha.tipoSuelo,
    precioHora: numero(cancha.precioHora),
    cubierta: cancha.cubierta ?? null,
    activa: cancha.estado === 'Disponible',
    estado: cancha.estado,
    imagenUrl: cancha.imagenUrl ?? null,
  };
}

export function serializarCliente(usuario?: User | null) {
  if (!usuario) return null;
  return {
    id: usuario.id,
    nombre: nombreUsuario(usuario),
    correo: usuario.correo,
    email: usuario.correo,
    celular: usuario.celular ?? null,
  };
}

export function serializarConstancia(
  constancia?: ConstanciaReserva | null,
  reservaId?: number,
) {
  if (!constancia) return null;
  return {
    id: constancia.id,
    codigo: constancia.codigo,
    reservaId: constancia.reserva?.id_reserva ?? reservaId ?? null,
    clienteNombre: constancia.clienteNombre,
    clienteCorreo: constancia.clienteCorreo,
    clienteEmail: constancia.clienteCorreo,
    canchaNombre: constancia.canchaNombre,
    fecha: fechaDesdeValor(constancia.fecha),
    horaInicio: normalizarHora(constancia.horaInicio),
    horaFin: normalizarHora(constancia.horaFin),
    duracionMinutos: numero(constancia.duracionMinutos),
    horas: redondear2(numero(constancia.duracionMinutos) / 60),
    precioHora: numero(constancia.precioHora),
    total: numero(constancia.total),
    generadoEn: iso(constancia.generadoEn),
  };
}

export function serializarPago(pago: Pago) {
  const comprobanteArchivo = pago.comprobanteArchivo ?? null;
  return {
    id: pago.id_pago,
    monto: numero(pago.monto),
    metodo: pago.metodo,
    referencia: pago.referenciaPago ?? null,
    estado: pago.estado,
    observacion: pago.observacion ?? null,
    comprobanteUrl: comprobanteArchivo
      ? rutaPublicaApi(`/pagos/${pago.id_pago}/comprobante-archivo`)
      : null,
    comprobanteDisponible: Boolean(comprobanteArchivo),
    verificadoPor: pago.verificadoPor
      ? {
          id: pago.verificadoPor.id,
          nombre: nombreUsuario(pago.verificadoPor),
        }
      : null,
    verificadoEn: iso(pago.verificadoEn),
    createdAt: iso(pago.createdAt ?? pago.fechaPago),
    updatedAt: iso(pago.updatedAt ?? pago.createdAt ?? pago.fechaPago),
    reserva: pago.reserva ? serializarReservaBase(pago.reserva) : null,
  };
}

function serializarDetalle(detalle: DetalleReserva) {
  const horaInicio = normalizarHora(detalle.hora_inicio);
  const horaFin = normalizarHora(detalle.hora_fin);
  const duracion =
    numero(detalle.duracionMinutos) ||
    calcularDuracionMinutos(horaInicio, horaFin);
  return {
    id: detalle.id_detalle,
    cancha: serializarCancha(detalle.cancha),
    horaInicio,
    horaFin,
    duracionMinutos: Number.isFinite(duracion) ? duracion : 0,
    horas: Number.isFinite(duracion) ? redondear2(duracion / 60) : 0,
    precioHora: numero(detalle.precioHora),
    subtotal: numero(detalle.subtotal),
  };
}

/**
 * Versión sin pagos para evitar ciclos al incluir una reserva dentro de un
 * pago. Es la base del contrato nuevo (camelCase).
 */
export function serializarReservaBase(reserva: Reserva) {
  const detalles = [...(reserva.detalles ?? [])].sort(
    (a, b) => a.id_detalle - b.id_detalle,
  );
  const principal = detalles[0];
  const fecha = fechaDesdeValor(reserva.fecha) || fechaDesdeValor(reserva.fecha_reserva);
  const horaInicio = normalizarHora(principal?.hora_inicio);
  const horaFin = normalizarHora(principal?.hora_fin);
  const duracion =
    numero(principal?.duracionMinutos) ||
    calcularDuracionMinutos(horaInicio, horaFin);
  const total =
    numero(reserva.total) ||
    redondear2(
      detalles.reduce((suma, detalle) => suma + numero(detalle.subtotal), 0),
    );

  return {
    id: reserva.id_reserva,
    codigo: reserva.codigo,
    estado: normalizarEstadoReserva(reserva.estado) as EstadoReserva,
    fecha,
    horaInicio,
    horaFin,
    duracionMinutos: Number.isFinite(duracion) ? duracion : 0,
    horas: Number.isFinite(duracion) ? redondear2(duracion / 60) : 0,
    precioHora:
      numero(principal?.precioHora) ||
      numero(principal?.cancha?.precioHora),
    total,
    cancha: serializarCancha(principal?.cancha),
    cliente: serializarCliente(reserva.usuario),
    detalles: detalles.map(serializarDetalle),
    creadaEn: iso(reserva.created_at ?? reserva.fecha_reserva),
    actualizadaEn: iso(reserva.updated_at ?? reserva.created_at ?? reserva.fecha_reserva),
    fechaLimitePago: iso(reserva.fecha_limite_pago),
    createdAt: iso(reserva.created_at ?? reserva.fecha_reserva),
    updatedAt: iso(reserva.updated_at ?? reserva.created_at ?? reserva.fecha_reserva),
  };
}

export function serializarReserva(reserva: Reserva) {
  const base = serializarReservaBase(reserva);
  const pagos = [...(reserva.pagos ?? [])].sort((a, b) => {
    const fechaA = new Date(a.createdAt ?? a.fechaPago ?? 0).getTime();
    const fechaB = new Date(b.createdAt ?? b.fechaPago ?? 0).getTime();
    if (fechaA !== fechaB) return fechaB - fechaA;
    return b.id_pago - a.id_pago;
  });
  const pagoActual = pagos[0] ?? null;

  return {
    ...base,
    pagoActual: pagoActual ? serializarPago(pagoActual) : null,
    pagos: pagos.map(serializarPago),
    detalle: serializarConstancia(reserva.constancia, reserva.id_reserva),
  };
}
