import { BadRequestException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import type { EntityManager } from 'typeorm';
import { ConstanciaReserva } from './entities/constancia-reserva.entity';
import type { Reserva } from './entities/reserva.entity';
import { esEstadoAceptado } from './reserva.constants';
import {
  calcularDuracionMinutos,
  fechaDesdeValor,
  generarCodigoConstancia,
  normalizarHora,
  redondear2,
} from './reserva.utils';

function codigoUnico(fecha: string): string {
  return generarCodigoConstancia(fecha, randomBytes(4).toString('hex'));
}

/**
 * Crea (o reutiliza) la constancia inmutable de una reserva aceptada.
 * Debe invocarse dentro de una transacción con la reserva bloqueada.
 */
export async function crearConstanciaDesdeReserva(
  manager: EntityManager,
  reserva: Reserva,
): Promise<ConstanciaReserva | null> {
  const existente = await manager.findOne(ConstanciaReserva, {
    where: { reserva: { id_reserva: reserva.id_reserva } },
  });
  if (existente) return existente;

  if (!esEstadoAceptado(reserva.estado)) {
    throw new BadRequestException(
      'Solo una reserva aceptada puede generar su constancia de detalle.',
    );
  }

  const detalles = [...(reserva.detalles ?? [])].sort(
    (a, b) => a.id_detalle - b.id_detalle,
  );
  // El contrato nuevo crea una reserva por cancha. Las reservas historicas con
  // varias lineas se conservan y se pueden aprobar, pero no se les fabrica una
  // constancia parcial que parezca representar toda la reserva.
  if (detalles.length > 1) return null;
  const detalle = detalles[0];
  if (!detalle) {
    throw new BadRequestException(
      'La reserva no tiene detalles y no puede generar su constancia.',
    );
  }

  const fecha =
    fechaDesdeValor(reserva.fecha) || fechaDesdeValor(reserva.fecha_reserva);
  const horaInicio = normalizarHora(detalle.hora_inicio);
  const horaFin = normalizarHora(detalle.hora_fin);
  const duracion =
    Number(detalle.duracionMinutos) ||
    calcularDuracionMinutos(horaInicio, horaFin);
  if (
    !fecha ||
    !horaInicio ||
    !horaFin ||
    !Number.isFinite(duracion) ||
    duracion <= 0
  ) {
    throw new BadRequestException(
      'Los datos de la reserva no permiten generar una constancia válida.',
    );
  }

  const clienteNombre =
    (
      [
        reserva.usuario?.nombres,
        reserva.usuario?.apellido_paterno,
        reserva.usuario?.apellido_materno,
      ]
        .filter(Boolean)
        .join(' ')
        .trim() || 'Cliente'
    ).slice(0, 200);
  const canchaNombre = (
    detalle.cancha?.nombreCancha ?? `Cancha #${detalle.cancha?.codCancha ?? ''}`
  ).slice(0, 100);
  const clienteCorreo = (reserva.usuario?.correo ?? '').slice(0, 150);
  const total =
    Number(reserva.total) ||
    redondear2(
      (reserva.detalles ?? []).reduce(
        (suma, item) => suma + (Number(item.subtotal) || 0),
        0,
      ),
    );

  const constancia = manager.create(ConstanciaReserva, {
    codigo: codigoUnico(fecha),
    reserva,
    clienteNombre,
    clienteCorreo,
    canchaNombre,
    fecha,
    horaInicio,
    horaFin,
    duracionMinutos: Math.round(duracion),
    precioHora:
      Number(detalle.precioHora) ||
      Number(detalle.cancha?.precioHora) ||
      0,
    total,
    generadoEn: new Date(),
  });
  return manager.save(constancia);
}
