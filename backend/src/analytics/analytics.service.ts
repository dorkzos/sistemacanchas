import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AnalyticsQueryDto } from './dto/analytics-query.dto';

type RangoAnalitico = { desde: string; hasta: string };
type ComparacionAnalitica = { actual: number; anterior: number; variacionPorcentual: number | null };

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(private readonly dataSource: DataSource) {}

  private rango(query: AnalyticsQueryDto): RangoAnalitico {
    const hasta = query.hasta ?? new Date().toISOString().slice(0, 10);
    const fechaInicio = new Date();
    fechaInicio.setDate(fechaInicio.getDate() - 30);
    const desde = query.desde ?? fechaInicio.toISOString().slice(0, 10);

    if (Number.isNaN(Date.parse(desde)) || Number.isNaN(Date.parse(hasta))) {
      throw new BadRequestException('El rango de fechas no es válido.');
    }
    if (desde > hasta) {
      throw new BadRequestException('La fecha inicial no puede ser posterior a la fecha final.');
    }
    const dias = Math.ceil((Date.parse(hasta) - Date.parse(desde)) / 86400000) + 1;
    if (dias > 366) {
      throw new BadRequestException('El rango analítico no puede superar 366 días.');
    }
    return { desde, hasta };
  }

  private fechaRelativa(fecha: string, dias: number): string {
    const resultado = new Date(`${fecha}T00:00:00Z`);
    resultado.setUTCDate(resultado.getUTCDate() + dias);
    return resultado.toISOString().slice(0, 10);
  }

  private periodoAnterior(rango: RangoAnalitico): RangoAnalitico {
    const dias = Math.ceil((Date.parse(rango.hasta) - Date.parse(rango.desde)) / 86400000) + 1;
    const hasta = this.fechaRelativa(rango.desde, -1);
    return { desde: this.fechaRelativa(hasta, -(dias - 1)), hasta };
  }

  private async consulta<T>(sql: string, parametros: unknown[] = []): Promise<T[]> {
    try {
      return await this.dataSource.query(sql, parametros);
    } catch (error) {
      this.logger.warn(`Consulta analítica no disponible (${error instanceof Error ? error.name : 'error desconocido'}).`);
      throw new ServiceUnavailableException('No se pudo consultar la información analítica en este momento.');
    }
  }

  private numero(valor: unknown): number {
    const resultado = Number(valor);
    return Number.isFinite(resultado) ? resultado : 0;
  }

  private comparacion(actual: unknown, anterior: unknown): ComparacionAnalitica {
    const actualNumero = this.numero(actual);
    const anteriorNumero = this.numero(anterior);
    const variacionPorcentual = anteriorNumero === 0
      ? (actualNumero === 0 ? 0 : null)
      : Math.round(((actualNumero - anteriorNumero) / anteriorNumero) * 1000) / 10;
    return { actual: actualNumero, anterior: anteriorNumero, variacionPorcentual };
  }

  async dashboard(query: AnalyticsQueryDto) {
    const rango = this.rango(query);
    const anterior = this.periodoAnterior(rango);
    const [usuarios, canchas, reservas, ingresos, reservasAnteriores, ingresosAnteriores, canceladas, pagos] = await Promise.all([
      this.consulta<{ total: string }>('SELECT COUNT(*)::int AS total FROM users WHERE deleted_at IS NULL'),
      this.consulta<{ total: string }>("SELECT COUNT(*)::int AS total FROM cancha WHERE estado = 'Disponible'"),
      this.consulta<{ total: string }>(
        "SELECT COUNT(*)::int AS total FROM reserva WHERE fecha_reserva::date BETWEEN $1 AND $2 AND estado NOT IN ('CANCELADO', 'RECHAZADO')",
        [rango.desde, rango.hasta],
      ),
      this.consulta<{ total: string }>(
        "SELECT COALESCE(SUM(p.monto), 0)::numeric AS total FROM pago p WHERE p.estado = 'APROBADO' AND p.fecha_pago::date BETWEEN $1 AND $2",
        [rango.desde, rango.hasta],
      ),
      this.consulta<{ total: string }>(
        "SELECT COUNT(*)::int AS total FROM reserva WHERE fecha_reserva::date BETWEEN $1 AND $2 AND estado NOT IN ('CANCELADO', 'RECHAZADO')",
        [anterior.desde, anterior.hasta],
      ),
      this.consulta<{ total: string }>(
        "SELECT COALESCE(SUM(p.monto), 0)::numeric AS total FROM pago p WHERE p.estado = 'APROBADO' AND p.fecha_pago::date BETWEEN $1 AND $2",
        [anterior.desde, anterior.hasta],
      ),
      this.consulta<{ total: string }>(
        "SELECT COUNT(*)::int AS total FROM reserva WHERE fecha_reserva::date BETWEEN $1 AND $2 AND estado = 'CANCELADO'",
        [rango.desde, rango.hasta],
      ),
      this.consulta<{ total: string; aprobados: string }>(
        'SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE estado = \'APROBADO\')::int AS aprobados FROM pago WHERE fecha_pago::date BETWEEN $1 AND $2',
        [rango.desde, rango.hasta],
      ),
    ]);

    const reservasActuales = this.numero(reservas[0]?.total);
    const ingresosActuales = this.numero(ingresos[0]?.total);
    const canceladasActuales = this.numero(canceladas[0]?.total);
    const pagosTotales = this.numero(pagos[0]?.total);
    const pagosAprobados = this.numero(pagos[0]?.aprobados);

    return {
      rango,
      periodoAnterior: anterior,
      indicadores: {
        usuarios: this.numero(usuarios[0]?.total),
        canchasDisponibles: this.numero(canchas[0]?.total),
        reservas: reservasActuales,
        ingresos: ingresosActuales,
        canceladas: canceladasActuales,
      },
      comparacion: {
        reservas: this.comparacion(reservasActuales, reservasAnteriores[0]?.total),
        ingresos: this.comparacion(ingresosActuales, ingresosAnteriores[0]?.total),
      },
      tasas: {
        cancelacion: reservasActuales + canceladasActuales > 0
          ? Math.round((canceladasActuales / (reservasActuales + canceladasActuales)) * 1000) / 10
          : 0,
        aprobacionPagos: pagosTotales > 0 ? Math.round((pagosAprobados / pagosTotales) * 1000) / 10 : 0,
      },
      generadoEn: new Date().toISOString(),
    };
  }

  async reservas(query: AnalyticsQueryDto) {
    const rango = this.rango(query);
    const filas = await this.consulta<{ fecha: string; cantidad: string }>(
      "SELECT dias.dia::date AS fecha, COUNT(r.id_reserva)::int AS cantidad FROM generate_series($1::date, $2::date, interval '1 day') AS dias(dia) LEFT JOIN reserva r ON r.fecha_reserva::date = dias.dia::date AND r.estado NOT IN ('CANCELADO', 'RECHAZADO') GROUP BY dias.dia ORDER BY dias.dia",
      [rango.desde, rango.hasta],
    );
    const datos = filas.map((fila) => ({ fecha: fila.fecha, cantidad: this.numero(fila.cantidad) }));
    const disponible = datos.some((fila) => fila.cantidad > 0);
    return {
      rango,
      disponible,
      datos,
      mensaje: disponible ? null : 'No hay reservas en el período seleccionado.',
    };
  }

  async pagos(query: AnalyticsQueryDto) {
    const rango = this.rango(query);
    const filas = await this.consulta<{ estado: string; cantidad: string; monto: string }>(
      'SELECT estado, COUNT(*)::int AS cantidad, COALESCE(SUM(monto), 0)::numeric AS monto FROM pago WHERE fecha_pago::date BETWEEN $1 AND $2 GROUP BY estado ORDER BY estado',
      [rango.desde, rango.hasta],
    );
    return {
      rango,
      disponible: filas.length > 0,
      datos: filas.map((fila) => ({ estado: fila.estado, cantidad: this.numero(fila.cantidad), monto: this.numero(fila.monto) })),
      mensaje: filas.length > 0 ? null : 'Aún no existen datos de pagos disponibles para el período seleccionado.',
    };
  }

  async clientes(query: AnalyticsQueryDto) {
    const rango = this.rango(query);
    const filas = await this.consulta<{ total: string; clientes_activos: string; clientes_nuevos: string; clientes_recurrentes: string }>(
      "SELECT COUNT(*)::int AS total, COUNT(DISTINCT r.id_usuario)::int AS clientes_activos, COUNT(DISTINCT CASE WHEN u.created_at::date BETWEEN $1 AND $2 THEN r.id_usuario END)::int AS clientes_nuevos, COUNT(DISTINCT CASE WHEN u.created_at::date < $1 THEN r.id_usuario END)::int AS clientes_recurrentes FROM reserva r INNER JOIN users u ON u.id = r.id_usuario WHERE r.fecha_reserva::date BETWEEN $1 AND $2 AND r.estado NOT IN ('CANCELADO', 'RECHAZADO') AND u.rol = 'CLIENTE' AND u.deleted_at IS NULL",
      [rango.desde, rango.hasta],
    );
    return {
      rango,
      totalReservas: this.numero(filas[0]?.total),
      clientesActivos: this.numero(filas[0]?.clientes_activos),
      clientesNuevos: this.numero(filas[0]?.clientes_nuevos),
      clientesRecurrentes: this.numero(filas[0]?.clientes_recurrentes),
    };
  }

  async graficosCanchas(query: AnalyticsQueryDto) {
    const rango = this.rango(query);
    const filas = await this.consulta<{ cancha: string; reservas: string; ingresos: string }>(
      "SELECT c.nombre_cancha AS cancha, COUNT(DISTINCT r.id_reserva)::int AS reservas, COALESCE(SUM(CASE WHEN EXISTS (SELECT 1 FROM pago p WHERE p.id_reserva = r.id_reserva AND p.estado = 'APROBADO') THEN d.subtotal ELSE 0 END), 0)::numeric AS ingresos FROM cancha c LEFT JOIN detalle_reserva d ON d.cod_cancha = c.cod_cancha LEFT JOIN reserva r ON r.id_reserva = d.id_reserva AND r.fecha_reserva::date BETWEEN $1 AND $2 AND r.estado NOT IN ('CANCELADO', 'RECHAZADO') GROUP BY c.cod_cancha, c.nombre_cancha ORDER BY reservas DESC, cancha",
      [rango.desde, rango.hasta],
    );
    return { rango, datos: filas.map((fila) => ({ cancha: fila.cancha, reservas: this.numero(fila.reservas), ingresos: this.numero(fila.ingresos) })) };
  }

  async graficosReservas(query: AnalyticsQueryDto) {
    const rango = this.rango(query);
    const filas = await this.consulta<{ estado: string; cantidad: string }>(
      'SELECT estado, COUNT(*)::int AS cantidad FROM reserva WHERE fecha_reserva::date BETWEEN $1 AND $2 GROUP BY estado ORDER BY estado',
      [rango.desde, rango.hasta],
    );
    return { rango, datos: filas.map((fila) => ({ estado: fila.estado, cantidad: this.numero(fila.cantidad) })) };
  }

  async cambioPrecio() {
    const filas = await this.consulta<{ promedio: string; minimo: string; maximo: string }>(
      'SELECT AVG(precio_hora)::numeric AS promedio, MIN(precio_hora)::numeric AS minimo, MAX(precio_hora)::numeric AS maximo FROM cancha WHERE estado <> $1',
      ['Inactiva'],
    );
    const promedio = this.numero(filas[0]?.promedio);
    const minimo = this.numero(filas[0]?.minimo);
    const maximo = this.numero(filas[0]?.maximo);
    const variacion = promedio > 0 ? (maximo - minimo) / promedio : 0;
    return {
      promedio,
      minimo,
      maximo,
      indiceVariacionPrecios: Math.min(1, Math.max(0, variacion)),
      interpretacion: promedio > 0
        ? 'Indicador relativo de dispersión entre los precios actuales; no representa una probabilidad ni un cambio observado en el tiempo.'
        : 'No hay precios suficientes para calcular el indicador.',
    };
  }

  async predictivos(query: AnalyticsQueryDto) {
    const rango = this.rango(query);
    const anterior = this.periodoAnterior(rango);
    const historial = await this.consulta<{ reservas: string; ingresos: string; reservas_anteriores: string; ingresos_anteriores: string }>(
      "SELECT (SELECT COUNT(*) FROM reserva r WHERE r.fecha_reserva::date BETWEEN $1 AND $2 AND r.estado NOT IN ('CANCELADO', 'RECHAZADO'))::numeric AS reservas, (SELECT COALESCE(SUM(p.monto), 0) FROM pago p WHERE p.fecha_pago::date BETWEEN $1 AND $2 AND p.estado = 'APROBADO')::numeric AS ingresos, (SELECT COUNT(*) FROM reserva r WHERE r.fecha_reserva::date BETWEEN $3 AND $4 AND r.estado NOT IN ('CANCELADO', 'RECHAZADO'))::numeric AS reservas_anteriores, (SELECT COALESCE(SUM(p.monto), 0) FROM pago p WHERE p.fecha_pago::date BETWEEN $3 AND $4 AND p.estado = 'APROBADO')::numeric AS ingresos_anteriores",
      [rango.desde, rango.hasta, anterior.desde, anterior.hasta],
    );
    const dias = Math.max(1, Math.ceil((Date.parse(rango.hasta) - Date.parse(rango.desde)) / 86400000) + 1);
    const reservasDiarias = this.numero(historial[0]?.reservas) / dias;
    const ingresosDiarios = this.numero(historial[0]?.ingresos) / dias;
    const cambioPrecio = await this.cambioPrecio();
    const reservasComparacion = this.comparacion(historial[0]?.reservas, historial[0]?.reservas_anteriores);
    const ingresosComparacion = this.comparacion(historial[0]?.ingresos, historial[0]?.ingresos_anteriores);
    const datosSuficientes = this.numero(historial[0]?.reservas) >= 5;
    return {
      rango,
      periodoAnterior: anterior,
      metodologia: 'Proyección base por promedio diario y comparación con el período anterior; requiere más historial para una predicción avanzada.',
      demandaFutura: { horizonteDias: 7, reservasEstimadas: Math.round(reservasDiarias * 7 * 100) / 100 },
      proyeccionIngresos: { horizonteDias: 7, ingresosEstimados: Math.round(ingresosDiarios * 7 * 100) / 100 },
      indicadorCambioPrecio: cambioPrecio,
      tendencia: {
        reservas: reservasComparacion.variacionPorcentual,
        ingresos: ingresosComparacion.variacionPorcentual,
        direccion: reservasComparacion.variacionPorcentual === null
          ? 'NUEVA'
          : reservasComparacion.variacionPorcentual > 0
            ? 'CRECIENTE'
            : reservasComparacion.variacionPorcentual < 0 ? 'DECRECIENTE' : 'ESTABLE',
      },
      confianza: datosSuficientes && dias >= 14 ? 'MEDIA' : 'BAJA',
      datosSuficientes,
    };
  }
}
