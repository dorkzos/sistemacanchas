"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnalyticsService } from "@/services/api";
import styles from "./analitica.module.css";

type Dashboard = {
  indicadores: { usuarios: number; canchasDisponibles: number; reservas: number; ingresos: number };
  rango: { desde: string; hasta: string };
};

type Predictivos = {
  demandaFutura: { horizonteDias: number; reservasEstimadas: number };
  proyeccionIngresos: { horizonteDias: number; ingresosEstimados: number };
  indicadorCambioPrecio: { indiceVariacionPrecios: number; interpretacion: string };
  datosSuficientes: boolean;
  metodologia: string;
};

type GraficoCancha = { cancha: string; reservas: number; ingresos: number };
type GraficoReserva = { estado: string; cantidad: number };
type EstadisticaReserva = { fecha: string; cantidad: number };
type SerieReservas = { disponible: boolean; datos?: EstadisticaReserva[]; mensaje?: string };
type EstadisticaPago = { estado: string; cantidad: number; monto: number };
type Pagos = { disponible: boolean; datos: EstadisticaPago[]; mensaje?: string };
type Clientes = { totalReservas: number; clientesActivos: number };

function formatoFecha(fecha: Date) {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return `${anio}-${mes}-${dia}`;
}

function fechaInicial() {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() - 30);
  return formatoFecha(fecha);
}

function moneda(valor: unknown) {
  const n = Number(valor);
  return `Bs. ${(Number.isFinite(n) ? n : 0).toLocaleString("es-BO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function numero(valor: unknown) {
  const n = Number(valor);
  return (Number.isFinite(n) ? n : 0).toLocaleString("es-BO", { maximumFractionDigits: 2 });
}

function TarjetaIndicador({ etiqueta, valor, detalle }: { etiqueta: string; valor: string | number; detalle: string }) {
  return (
    <article className={styles.kpi}>
      <span className={styles.kpiLabel}>{etiqueta}</span>
      <strong className={styles.kpiValue}>{valor}</strong>
      <span className={styles.kpiDetail}>{detalle}</span>
    </article>
  );
}

function Barras({
  filas,
  etiqueta,
  formatoValor = (dato: number) => numero(dato),
  vacio,
}: {
  filas: Array<{ etiqueta: string; valor: number }>;
  etiqueta: string;
  formatoValor?: (dato: number) => string;
  vacio: string;
}) {
  const maximo = Math.max(0, ...filas.map((fila) => fila.valor));
  if (!filas.length) return <p className={styles.empty}>{vacio}</p>;

  return (
    <div className={styles.barList} role="list" aria-label={etiqueta}>
      {filas.map((fila) => {
        const porcentaje = maximo > 0 ? Math.max(0, Math.min(100, (fila.valor / maximo) * 100)) : 0;
        return (
          <div className={styles.barRow} role="listitem" key={fila.etiqueta}>
            <div className={styles.barCaption}>
              <span className={styles.barLabel} title={fila.etiqueta}>{fila.etiqueta}</span>
              <strong className={styles.barValue}>{formatoValor(fila.valor)}</strong>
            </div>
            <div className={styles.barTrack} aria-hidden="true">
              <span className={styles.barFill} style={{ width: `${porcentaje}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function AnaliticaPage() {
  const router = useRouter();
  const [desde, setDesde] = useState(fechaInicial);
  const [hasta, setHasta] = useState(() => formatoFecha(new Date()));
  const [periodo, setPeriodo] = useState(() => ({ desde: fechaInicial(), hasta: formatoFecha(new Date()) }));
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [predictivos, setPredictivos] = useState<Predictivos | null>(null);
  const [canchas, setCanchas] = useState<GraficoCancha[]>([]);
  const [reservas, setReservas] = useState<GraficoReserva[]>([]);
  const [actividad, setActividad] = useState<EstadisticaReserva[]>([]);
  const [pagos, setPagos] = useState<Pagos | null>(null);
  const [clientes, setClientes] = useState<Clientes | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [autorizado, setAutorizado] = useState(false);

  const cargarAnalitica = useCallback(async () => {
    if (!periodo.desde || !periodo.hasta || periodo.desde > periodo.hasta) {
      setError("Selecciona un rango válido: la fecha inicial no puede ser posterior a la final.");
      setDashboard(null);
      setPredictivos(null);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");
      const [panel, predicciones, graficoCanchas, graficoReservas, serieReservas, resumenPagos, resumenClientes] = await Promise.all([
        AnalyticsService.dashboard<Dashboard>(periodo.desde, periodo.hasta),
        AnalyticsService.predictivos<Predictivos>(periodo.desde, periodo.hasta),
        AnalyticsService.graficosCanchas<{ datos?: GraficoCancha[] }>(periodo.desde, periodo.hasta),
        AnalyticsService.graficosReservas<{ datos?: GraficoReserva[] }>(periodo.desde, periodo.hasta),
        AnalyticsService.reservas<SerieReservas>(periodo.desde, periodo.hasta),
        AnalyticsService.pagos<Pagos>(periodo.desde, periodo.hasta),
        AnalyticsService.clientes<Clientes>(periodo.desde, periodo.hasta),
      ]);
      setDashboard(panel);
      setPredictivos(predicciones);
      setCanchas(graficoCanchas.datos ?? []);
      setReservas(graficoReservas.datos ?? []);
      setActividad(serieReservas.disponible ? serieReservas.datos ?? [] : []);
      setPagos(resumenPagos);
      setClientes(resumenClientes);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo cargar la información analítica.");
      setDashboard(null);
      setPredictivos(null);
      setCanchas([]);
      setReservas([]);
      setActividad([]);
      setPagos(null);
      setClientes(null);
    } finally {
      setLoading(false);
    }
  }, [periodo]);

  useEffect(() => {
    const token = window.localStorage.getItem("access_token") ?? window.localStorage.getItem("token");
    const raw = window.localStorage.getItem("usuario");
    try {
      const usuario = raw ? JSON.parse(raw) as { rol?: string } : null;
      if (!token || usuario?.rol !== "ADMINISTRADOR") {
        router.replace(token ? "/portal" : "/login");
        return;
      }
      setAutorizado(true);
    } catch {
      window.localStorage.removeItem("usuario");
      window.localStorage.removeItem("access_token");
      router.replace("/login");
    }
  }, [router]);

  useEffect(() => { if (autorizado) void cargarAnalitica(); }, [autorizado, cargarAnalitica]);

  if (!autorizado) {
    return <main className={styles.checking}>Validando permisos de administrador…</main>;
  }

  return (
    <main className={styles.page}>
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <span className={styles.brandMark} aria-hidden="true">C</span>
          <span>Sistema de Gestión de Canchas</span>
          <span className={styles.topbarSection}>Analítica</span>
        </div>
      </header>

      <div className={styles.container}>
        <Link href="/gestion-canchas" className={styles.backLink}>← Volver a gestión</Link>

        <div className={styles.headingRow}>
          <div>
            <p className={styles.eyebrow}>PANEL DEL ADMINISTRADOR</p>
            <h1>Analítica de datos</h1>
            <p className={styles.subtitle}>Indicadores y comportamiento del sistema según el período seleccionado.</p>
          </div>
          <form className={styles.filters} onSubmit={(event) => { event.preventDefault(); if (desde && hasta && desde <= hasta) setPeriodo({ desde, hasta }); else setError("Selecciona un rango válido: la fecha inicial no puede ser posterior a la final."); }}>
            <label>Desde<input type="date" value={desde} max={hasta || undefined} onChange={(event) => setDesde(event.target.value)} /></label>
            <label>Hasta<input type="date" value={hasta} min={desde || undefined} onChange={(event) => setHasta(event.target.value)} /></label>
            <button className={styles.updateButton} type="submit" disabled={loading || !desde || !hasta || desde > hasta}>
              {loading ? "Actualizando…" : "Actualizar"}
            </button>
          </form>
        </div>

        {error && <div className={styles.error} role="alert"><span>{error}</span><button type="button" onClick={() => void cargarAnalitica()}>Reintentar</button></div>}

        {loading && <div className={styles.loading} role="status" aria-live="polite">Cargando indicadores y estadísticas…</div>}

        {!loading && dashboard && (
          <>
            <section className={styles.kpiGrid} aria-label="Indicadores principales">
              <TarjetaIndicador etiqueta="Usuarios registrados" valor={numero(dashboard.indicadores.usuarios)} detalle="Total actual del sistema" />
              <TarjetaIndicador etiqueta="Canchas disponibles" valor={numero(dashboard.indicadores.canchasDisponibles)} detalle="Estado disponible actualmente" />
              <TarjetaIndicador etiqueta="Reservas del período" valor={numero(dashboard.indicadores.reservas)} detalle={`${periodo?.desde} — ${periodo?.hasta}`} />
              <TarjetaIndicador etiqueta="Ingresos pagados" valor={moneda(dashboard.indicadores.ingresos)} detalle="Pagos simulados aprobados por fecha de pago" />
            </section>

            <section className={styles.forecast} aria-labelledby="forecast-title">
              <div className={styles.sectionHeading}>
                <div><p className={styles.eyebrow}>ESTIMACIONES</p><h2 id="forecast-title">Proyección de corto plazo</h2></div>
                <span className={styles.periodTag}>Siguientes 7 días</span>
              </div>
              {predictivos ? (
                <>
                  <div className={styles.forecastGrid}>
                    <article className={`${styles.forecastCard} ${styles.forecastGreen}`}>
                      <span>Demanda estimada</span><strong>{numero(predictivos.demandaFutura?.reservasEstimadas)} reservas</strong><small>Promedio diario del período seleccionado</small>
                    </article>
                    <article className={`${styles.forecastCard} ${styles.forecastBlue}`}>
                      <span>Ingresos pagados estimados</span><strong>{moneda(predictivos.proyeccionIngresos?.ingresosEstimados)}</strong><small>Basado en pagos aprobados del período</small>
                    </article>
                    <article className={`${styles.forecastCard} ${styles.forecastGold}`}>
                      <span>Variación entre precios actuales</span><strong>{Math.round((Number(predictivos.indicadorCambioPrecio?.indiceVariacionPrecios) || 0) * 100)}%</strong><small>Indicador de dispersión; no es una probabilidad</small>
                    </article>
                  </div>
                  <p className={styles.methodNote}>{predictivos.metodologia ?? "Sin metodología disponible."} {predictivos.datosSuficientes ? "" : "El período tiene pocas o ninguna reserva para estimar la demanda."} {predictivos.indicadorCambioPrecio?.interpretacion ?? ""}</p>
                </>
              ) : <p className={styles.empty}>No se pudieron cargar las estimaciones.</p>}
            </section>

            <section className={styles.statsGrid} aria-label="Estadísticas">
              <article className={styles.panel}>
                <div className={styles.panelHeading}><div><p className={styles.eyebrow}>RESERVAS</p><h2>Actividad diaria</h2></div><span className={styles.panelUnit}>reservas</span></div>
                <Barras etiqueta="Reservas por día" filas={actividad.map((fila) => ({ etiqueta: String(fila.fecha ?? '').slice(0, 10) || '—', valor: Number(fila.cantidad) || 0 }))} vacio="No hay actividad de reservas en este período." />
              </article>
              <article className={styles.panel}>
                <div className={styles.panelHeading}><div><p className={styles.eyebrow}>RESERVAS</p><h2>Reservas por estado</h2></div><span className={styles.panelUnit}>registros</span></div>
                <Barras etiqueta="Reservas agrupadas por estado" filas={reservas.map((fila) => ({ etiqueta: fila.estado ?? '—', valor: Number(fila.cantidad) || 0 }))} vacio="No hay reservas para agrupar por estado." />
              </article>
              <article className={styles.panel}>
                <div className={styles.panelHeading}><div><p className={styles.eyebrow}>PAGOS</p><h2>Estado de pagos</h2></div><span className={styles.panelUnit}>intentos</span></div>
                <Barras etiqueta="Pagos por estado" filas={(pagos?.datos ?? []).map((fila) => ({ etiqueta: fila.estado ?? '—', valor: Number(fila.cantidad) || 0 }))} formatoValor={(dato) => numero(dato)} vacio={pagos?.mensaje ?? "No hay pagos en este período."} />
                {!!pagos?.datos.length && <div className={styles.dataFootnote}>Montos por estado: {pagos.datos.map((fila) => `${fila.estado ?? '—'}: ${moneda(fila.monto)}`).join(" · ")}</div>}
              </article>
              <article className={styles.panel}>
                <div className={styles.panelHeading}><div><p className={styles.eyebrow}>CLIENTES</p><h2>Uso del sistema</h2></div><span className={styles.panelUnit}>{periodo?.desde} — {periodo?.hasta}</span></div>
                {clientes ? (
                  <div className={styles.clientSummary}>
                    <div><strong>{numero(clientes.clientesActivos)}</strong><span>clientes con reservas en el período</span></div>
                    <div><strong>{numero(clientes.totalReservas)}</strong><span>reservas realizadas por clientes</span></div>
                  </div>
                ) : <p className={styles.empty}>No se pudieron cargar las estadísticas de clientes.</p>}
              </article>
              <article className={styles.panel}>
                <div className={styles.panelHeading}><div><p className={styles.eyebrow}>CANCHAS</p><h2>Reservas por cancha</h2></div><span className={styles.panelUnit}>reservas</span></div>
                <Barras etiqueta="Reservas por cancha" filas={canchas.map((fila) => ({ etiqueta: fila.cancha ?? '—', valor: Number(fila.reservas) || 0 }))} vacio="No hay canchas o reservas para este período." />
                {!!canchas.length && <div className={styles.dataFootnote}>Ingresos pagados por cancha: {canchas.map((fila) => `${fila.cancha ?? '—'}: ${moneda(fila.ingresos)}`).join(" · ")}</div>}
              </article>
            </section>
            <p className={styles.disclaimer}>Las cifras históricas se calculan con los registros disponibles. Los pagos provienen de un simulador y no representan transacciones bancarias. Las estimaciones usan promedios simples, no incluyen intervalos de confianza y no garantizan resultados futuros.</p>
          </>
        )}
      </div>
    </main>
  );
}
