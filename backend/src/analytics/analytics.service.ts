import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AnalyticsQueryDto } from './dto/analytics-query.dto';

type RangoAnalitico = { desde: string; hasta: string };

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
    return { desde, hasta };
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

  async dashboard(query: AnalyticsQueryDto) {
    const rango = this.rango(query);
    const [usuarios, canchas, reservas, ingresos] = await Promise.all([
      this.consulta<{ total: string }>('SELECT COUNT(*)::int AS total FROM users'),
      this.consulta<{ total: string }>("SELECT COUNT(*)::int AS total FROM cancha WHERE estado = 'Disponible'"),
      this.consulta<{ total: string }>(
        'SELECT COUNT(*)::int AS total FROM reserva WHERE fecha_reserva::date BETWEEN $1 AND $2',
        [rango.desde, rango.hasta],
      ),
      this.consulta<{ total: string }>(
        "SELECT COALESCE(SUM(p.monto), 0)::numeric AS total FROM pago p WHERE p.estado = 'APROBADO' AND p.fecha_pago::date BETWEEN $1 AND $2",
        [rango.desde, rango.hasta],
      ),
    ]);

    return {
      rango,
      indicadores: {
        usuarios: this.numero(usuarios[0]?.total),
        canchasDisponibles: this.numero(canchas[0]?.total),
        reservas: this.numero(reservas[0]?.total),
        ingresos: this.numero(ingresos[0]?.total),
      },
      generadoEn: new Date().toISOString(),
    };
  }

  async reservas(query: AnalyticsQueryDto) {
    const rango = this.rango(query);
    const filas = await this.consulta<{ fecha: string; cantidad: string }>(
      'SELECT dias.dia::date AS fecha, COUNT(r.id_reserva)::int AS cantidad FROM generate_series($1::date, $2::date, interval \'1 day\') AS dias(dia) LEFT JOIN reserva r ON r.fecha_reserva::date = dias.dia::date GROUP BY dias.dia ORDER BY dias.dia',
      [rango.desde, rango.hasta],
    );
    const datos = filas.map((fila) => ({ fecha: fila.fecha, cantidad: this.numero(fila.cantidad) }));
    const disponible = datos.some((fila) => fila.cantidad > 0);
    return {
      rango,
      disponible,
      datos,
      mensaje: disponible ? undefined : 'No hay reservas en el período seleccionado.',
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
      mensaje: filas.length > 0 ? undefined : 'Aún no existen datos de pagos disponibles para el período seleccionado.',
    };
  }

  async clientes(query: AnalyticsQueryDto) {
    const rango = this.rango(query);
    const filas = await this.consulta<{ total: string; clientes_activos: string }>(
      "SELECT COUNT(*)::int AS total, COUNT(DISTINCT r.id_usuario)::int AS clientes_activos FROM reserva r INNER JOIN users u ON u.id = r.id_usuario WHERE r.fecha_reserva::date BETWEEN $1 AND $2 AND u.rol = 'CLIENTE'",
      [rango.desde, rango.hasta],
    );
    return {
      rango,
      totalReservas: this.numero(filas[0]?.total),
      clientesActivos: this.numero(filas[0]?.clientes_activos),
    };
  }

  async graficosCanchas(query: AnalyticsQueryDto) {
    const rango = this.rango(query);
    const filas = await this.consulta<{ cancha: string; reservas: string; ingresos: string }>(
      "SELECT c.nombre_cancha AS cancha, COUNT(DISTINCT r.id_reserva)::int AS reservas, COALESCE(SUM(CASE WHEN EXISTS (SELECT 1 FROM pago p WHERE p.id_reserva = r.id_reserva AND p.estado = 'APROBADO') THEN d.subtotal ELSE 0 END), 0)::numeric AS ingresos FROM cancha c LEFT JOIN detalle_reserva d ON d.cod_cancha = c.cod_cancha LEFT JOIN reserva r ON r.id_reserva = d.id_reserva AND r.fecha_reserva::date BETWEEN $1 AND $2 GROUP BY c.cod_cancha, c.nombre_cancha ORDER BY reservas DESC, cancha",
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
    const historial = await this.consulta<{ reservas: string; ingresos: string }>(
      "SELECT (SELECT COUNT(*) FROM reserva r WHERE r.fecha_reserva::date BETWEEN $1 AND $2 AND r.estado NOT IN ('CANCELADO', 'RECHAZADO'))::numeric AS reservas, (SELECT COALESCE(SUM(p.monto), 0) FROM pago p WHERE p.fecha_pago::date BETWEEN $1 AND $2 AND p.estado = 'APROBADO')::numeric AS ingresos",
      [rango.desde, rango.hasta],
    );
    const dias = Math.max(1, Math.ceil((Date.parse(rango.hasta) - Date.parse(rango.desde)) / 86400000) + 1);
    const reservasDiarias = this.numero(historial[0]?.reservas) / dias;
    const ingresosDiarios = this.numero(historial[0]?.ingresos) / dias;
    const cambioPrecio = await this.cambioPrecio();
    return {
      rango,
      metodologia: 'Proyección base por promedio diario del período seleccionado; requiere más historial para una predicción avanzada.',
      demandaFutura: { horizonteDias: 7, reservasEstimadas: Math.round(reservasDiarias * 7 * 100) / 100 },
      proyeccionIngresos: { horizonteDias: 7, ingresosEstimados: Math.round(ingresosDiarios * 7 * 100) / 100 },
      indicadorCambioPrecio: cambioPrecio,
      datosSuficientes: this.numero(historial[0]?.reservas) > 0,
    };
  }
}
