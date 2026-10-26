/**
 * Utilidades de fecha/hora del módulo de reservas.
 *
 * Todas las reglas de negocio (fecha de hoy, hora actual, día de la semana)
 * se calculan en la zona horaria del negocio, nunca en la zona del servidor.
 */

export const ZONA_HORARIA_NEGOCIO =
  process.env.BUSINESS_TIMEZONE?.trim() || 'America/La_Paz';

/** Ventana comercial de reservas, en minutos desde medianoche. */
export const HORA_APERTURA_RESERVAS = 8 * 60;
export const HORA_CIERRE_RESERVAS = 20 * 60;
export const DURACION_MAXIMA_RESERVA_MINUTOS = 4 * 60;

const FORMATO_FECHA = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONA_HORARIA_NEGOCIO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const FORMATO_HORA = new Intl.DateTimeFormat('en-GB', {
  timeZone: ZONA_HORARIA_NEGOCIO,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const MESES_ES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

const DIAS_ES = [
  'domingo',
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
];

export const NOMBRES_DIA_SEMANA = [
  '',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
];

export type PartesFecha = { anio: number; mes: number; dia: number };

/** Fecha de calendario (YYYY-MM-DD) en la zona del negocio. */
export function fechaEnZona(instante: Date = new Date()): string {
  const partes = FORMATO_FECHA.formatToParts(instante);
  const obtener = (tipo: string): string =>
    partes.find((parte) => parte.type === tipo)?.value ?? '';
  return `${obtener('year')}-${obtener('month')}-${obtener('day')}`;
}

/** Minutos transcurridos desde la medianoche en la zona del negocio. */
export function minutosDelDiaEnZona(instante: Date = new Date()): number {
  const partes = FORMATO_HORA.formatToParts(instante);
  const obtener = (tipo: string): number =>
    Number(partes.find((parte) => parte.type === tipo)?.value ?? 0);
  return obtener('hour') * 60 + obtener('minute');
}

/** Valida que sea una fecha de calendario real con formato YYYY-MM-DD. */
export function parseFecha(fecha: string): PartesFecha | null {
  if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    return null;
  }
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const comprobacion = new Date(Date.UTC(anio, mes - 1, dia));
  if (
    comprobacion.getUTCFullYear() !== anio ||
    comprobacion.getUTCMonth() !== mes - 1 ||
    comprobacion.getUTCDate() !== dia
  ) {
    return null;
  }
  return { anio, mes, dia };
}

export function esFechaCalendarioValida(fecha: string): boolean {
  return parseFecha(fecha) !== null;
}

/** Lunes = 1 ... domingo = 7 (ISO-8601). */
export function diaSemanaISO(fecha: string): number {
  const partes = parseFecha(fecha);
  if (!partes) return 0;
  const dia = new Date(
    Date.UTC(partes.anio, partes.mes - 1, partes.dia),
  ).getUTCDay();
  return dia === 0 ? 7 : dia;
}

/** Una fecha anterior a hoy (en la zona del negocio) no se puede reservar. */
export function fechaEnPasado(fecha: string): boolean {
  return fecha < fechaEnZona();
}

/** true cuando la hora de inicio ya pasó para la fecha de hoy. */
export function horaDeHoyYaPaso(minutos: number): boolean {
  return minutos <= minutosDelDiaEnZona();
}

/** Convierte "HH:mm", "HH:mm:ss" o "HH:mm:ss.sss" a "HH:mm". */
export function normalizarHora(hora: string | null | undefined): string {
  if (typeof hora !== 'string') return '';
  const coincidencia = /^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(hora.trim());
  if (!coincidencia) return '';
  const horas = Number(coincidencia[1]);
  const minutos = Number(coincidencia[2]);
  if (!Number.isInteger(horas) || !Number.isInteger(minutos)) return '';
  if (horas < 0 || horas > 23 || minutos < 0 || minutos > 59) return '';
  return `${String(horas).padStart(2, '0')}:${String(minutos).padStart(2, '0')}`;
}

/** Minutos desde medianoche; devuelve NaN si la hora no es válida. */
export function horaAMinutos(hora: string | null | undefined): number {
  const normalizada = normalizarHora(hora);
  if (!normalizada) return Number.NaN;
  const [horas, minutos] = normalizada.split(':').map(Number);
  return horas * 60 + minutos;
}

export function minutosAHora(minutos: number): string {
  const seguros = Math.max(0, Math.min(23 * 60 + 59, Math.trunc(minutos)));
  return `${String(Math.floor(seguros / 60)).padStart(2, '0')}:${String(seguros % 60).padStart(2, '0')}`;
}

export function calcularDuracionMinutos(
  horaInicio: string,
  horaFin: string,
): number {
  const inicio = horaAMinutos(horaInicio);
  const fin = horaAMinutos(horaFin);
  if (!Number.isFinite(inicio) || !Number.isFinite(fin) || fin <= inicio) {
    return Number.NaN;
  }
  return fin - inicio;
}

export function redondear2(valor: number): number {
  return Number((Number.isFinite(valor) ? valor : 0).toFixed(2));
}

/** Precio proporcional a la duración, con dos decimales. */
export function calcularSubtotal(
  precioHora: number,
  duracionMinutos: number,
): number {
  const precio = Number(precioHora);
  if (!Number.isFinite(precio) || !Number.isFinite(duracionMinutos)) return 0;
  return redondear2((precio * duracionMinutos) / 60);
}

/**
 * Instante compatible con la antigua columna fecha_reserva (timestamptz).
 * Se usa mediodía UTC para que la fecha no cambie al mostrarla en Bolivia.
 */
export function fechaLegacyTimestamp(fecha: string): string {
  return `${fecha}T12:00:00.000Z`;
}

/** Normaliza una fecha que puede venir como Date o string ISO. */
export function fechaDesdeValor(valor: string | Date | null | undefined): string {
  if (!valor) return '';
  if (valor instanceof Date) return fechaEnZona(valor);
  const coincidencia = /^(\d{4}-\d{2}-\d{2})/.exec(String(valor));
  return coincidencia?.[1] ?? '';
}

export function formatearFechaLarga(fecha: string): string {
  const partes = parseFecha(fecha);
  if (!partes) return fecha;
  return `${partes.dia} de ${MESES_ES[partes.mes - 1]} de ${partes.anio}`;
}

export function nombreDiaSemana(fecha: string): string {
  const partes = parseFecha(fecha);
  if (!partes) return '';
  const dia = new Date(
    Date.UTC(partes.anio, partes.mes - 1, partes.dia),
  ).getUTCDay();
  return DIAS_ES[dia];
}

export function formatearMoneda(valor: number | string | null | undefined): string {
  const numero = Number(valor);
  const seguro = Number.isFinite(numero) ? numero : 0;
  return `Bs. ${new Intl.NumberFormat('es-BO', {
    minimumFractionDigits: Number.isInteger(seguro) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(seguro)}`;
}

/** Código público legible: RES-20261025-A1B2C3. */
export function generarCodigoReserva(
  fecha: string,
  sufijo: string,
): string {
  const fechaCompacta = (parseFecha(fecha) ? fecha : fechaEnZona()).replace(
    /-/g,
    '',
  );
  const sufijoNormalizado = sufijo
    .toUpperCase()
    .replace(/[^A-F0-9]/g, '')
    .slice(0, 6)
    .padEnd(6, '0');
  return `RES-${fechaCompacta}-${sufijoNormalizado}`;
}

/** Código de la constancia de pago: CMP-20261025-A1B2C3. */
export function generarCodigoConstancia(
  fecha: string,
  sufijo: string,
): string {
  return generarCodigoReserva(fecha, sufijo).replace(/^RES-/, 'CMP-');
}

/**
 * Un rango es válido si está contenido en un bloque continuo formado por
 * franjas de atención activas para el día indicado. Las franjas con diaSemana
 * null son heredadas y aplican a todos los días.
 */
export function rangoDentroDeHorarios(
  horaInicio: string,
  horaFin: string,
  horarios: Array<{
    horaInicio: string;
    horaFinal: string;
    diaSemana?: number | null;
    activo?: boolean;
  }>,
  diaSemana: number,
): boolean {
  const inicio = horaAMinutos(horaInicio);
  const fin = horaAMinutos(horaFin);
  if (!Number.isFinite(inicio) || !Number.isFinite(fin) || fin <= inicio) {
    return false;
  }
  const bloques = horarios
    .filter((horario) => {
      if (horario.activo === false) return false;
      return horario.diaSemana == null || horario.diaSemana === diaSemana;
    })
    .map((horario) => ({
      inicio: horaAMinutos(horario.horaInicio),
      fin: horaAMinutos(horario.horaFinal),
    }))
    .filter(
      (horario) =>
        Number.isFinite(horario.inicio) &&
        Number.isFinite(horario.fin) &&
        horario.fin > horario.inicio,
    )
    .sort((a, b) => a.inicio - b.inicio)
    .reduce<Array<{ inicio: number; fin: number }>>((acumulados, horario) => {
      const ultimo = acumulados[acumulados.length - 1];
      if (ultimo && horario.inicio <= ultimo.fin) {
        ultimo.fin = Math.max(ultimo.fin, horario.fin);
      } else {
        acumulados.push({ ...horario });
      }
      return acumulados;
    }, []);

  return bloques.some((bloque) => {
    return inicio >= bloque.inicio && fin <= bloque.fin;
  });
}

export function rangosSeSolapan(
  inicioA: string,
  finA: string,
  inicioB: string,
  finB: string,
): boolean {
  const aInicio = horaAMinutos(inicioA);
  const aFin = horaAMinutos(finA);
  const bInicio = horaAMinutos(inicioB);
  const bFin = horaAMinutos(finB);
  if (![aInicio, aFin, bInicio, bFin].every(Number.isFinite)) return false;
  return aInicio < bFin && aFin > bInicio;
}
