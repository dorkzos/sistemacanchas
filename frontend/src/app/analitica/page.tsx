"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnalyticsService } from "@/services/api";
import styles from "./analitica.module.css";

type Dashboard = {
  indicadores: { usuarios: number; canchasDisponibles: number; reservas: number; ingresos: number; canceladas: number };
  rango: { desde: string; hasta: string };
  periodoAnterior: { desde: string; hasta: string };
  comparacion: {
    reservas: { actual: number; anterior: number; variacionPorcentual: number | null };
    ingresos: { actual: number; anterior: number; variacionPorcentual: number | null };
  };
  tasas: { cancelacion: number; aprobacionPagos: number };
};

type Predictivos = {
  demandaFutura: { horizonteDias: number; reservasEstimadas: number };
  proyeccionIngresos: { horizonteDias: number; ingresosEstimados: number };
  indicadorCambioPrecio: { indiceVariacionPrecios: number; interpretacion: string };
  tendencia: { reservas: number | null; ingresos: number | null; direccion: string };
  confianza: string;
  datosSuficientes: boolean;
  metodologia: string;
};

type GraficoCancha = { cancha: string; reservas: number; ingresos: number };
type GraficoReserva = { estado: string; cantidad: number };
type EstadisticaReserva = { fecha: string; cantidad: number };
type SerieReservas = { disponible: boolean; datos?: EstadisticaReserva[]; mensaje?: string };
type EstadisticaPago = { estado: string; cantidad: number; monto: number };
type Pagos = { disponible: boolean; datos: EstadisticaPago[]; mensaje?: string };
type Clientes = { totalReservas: number; clientesActivos: number; clientesNuevos: number; clientesRecurrentes: number };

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

function cambio(valor: number | null | undefined) {
  if (valor === null || valor === undefined) return "Sin período comparable";
  if (valor > 0) return `Sube ${numero(valor)}%`;
  if (valor < 0) return `Baja ${numero(Math.abs(valor))}%`;
  return "Sin variación";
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
  const [exportando, setExportando] = useState(false);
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

  const canchaPrincipal = canchas[0]?.cancha ?? "Sin datos";
  const diaPrincipal = actividad.reduce<EstadisticaReserva | null>((mayor, fila) => (
    !mayor || Number(fila.cantidad) > Number(mayor.cantidad) ? fila : mayor
  ), null);
  const promedioReserva = dashboard && dashboard.indicadores.reservas > 0
    ? dashboard.indicadores.ingresos / dashboard.indicadores.reservas
    : 0;

  async function exportarPdf() {
    if (!dashboard || !predictivos) return;
    try {
      setExportando(true);
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF({ unit: "mm", format: "a4" });
      const margen = 16;
      const ancho = 178;
      const fondo = [246, 250, 247] as const;
      const verde = [23, 107, 69] as const;
      const tinta = [31, 59, 45] as const;
      const gris = [98, 116, 105] as const;
      let y = 18;

      const encabezadoPagina = () => {
        pdf.setFillColor(...verde);
        pdf.rect(0, 0, 210, 10, "F");
        pdf.setTextColor(255, 255, 255);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(8);
        pdf.text("SISTEMA DE GESTIÓN DE CANCHAS  /  ANALÍTICA", margen, 6.5);
        pdf.setTextColor(...tinta);
      };

      const espacio = (altura: number) => {
        if (y + altura <= 280) return;
        pdf.addPage();
        y = 18;
        encabezadoPagina();
      };

      const texto = (valor: string, tamano = 9, negrita = false, color: readonly [number, number, number] = tinta, maxAncho = ancho) => {
        pdf.setFont("helvetica", negrita ? "bold" : "normal");
        pdf.setFontSize(tamano);
        pdf.setTextColor(...color);
        const lineas = pdf.splitTextToSize(valor, maxAncho);
        espacio(lineas.length * 4.5 + 3);
        pdf.text(lineas, margen, y);
        y += lineas.length * 4.5 + 3;
      };

      const seccion = (titulo: string, subtitulo?: string) => {
        espacio(13);
        pdf.setFillColor(...verde);
        pdf.roundedRect(margen, y - 4, ancho, 8, 2, 2, "F");
        pdf.setTextColor(255, 255, 255);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(10);
        pdf.text(titulo, margen + 5, y + 1.5);
        if (subtitulo) {
          pdf.setFont("helvetica", "normal");
          pdf.setFontSize(7);
          pdf.text(subtitulo, margen + ancho - 5, y + 1.5, { align: "right" });
        }
        y += 12;
      };

      const tarjeta = (x: number, titulo: string, valor: string, detalle: string, color: readonly [number, number, number]) => {
        pdf.setFillColor(...fondo);
        pdf.setDrawColor(220, 232, 223);
        pdf.roundedRect(x, y, 84, 25, 3, 3, "FD");
        pdf.setTextColor(...gris);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(7.5);
        pdf.text(titulo, x + 5, y + 7);
        pdf.setTextColor(...color);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(14);
        pdf.text(valor, x + 5, y + 15);
        pdf.setTextColor(...gris);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(7);
        pdf.text(pdf.splitTextToSize(detalle, 74), x + 5, y + 21);
      };

      const barras = (titulo: string, filas: Array<{ etiqueta: string; valor: number; detalle?: string }>, formatoValor = (valor: number) => numero(valor)) => {
        seccion(titulo);
        const maximo = Math.max(1, ...filas.map((fila) => fila.valor));
        if (!filas.length) {
          texto("No hay datos disponibles para este período.", 8, false, gris);
          return;
        }
        filas.forEach((fila) => {
          espacio(10);
          pdf.setFont("helvetica", "normal");
          pdf.setFontSize(8);
          pdf.setTextColor(...tinta);
          pdf.text(fila.etiqueta, margen, y);
          pdf.setFont("helvetica", "bold");
          pdf.text(formatoValor(fila.valor), margen + ancho, y, { align: "right" });
          if (fila.detalle) {
            pdf.setFont("helvetica", "normal");
            pdf.setFontSize(6.5);
            pdf.setTextColor(...gris);
            pdf.text(fila.detalle, margen + ancho - 24, y, { align: "right" });
          }
          y += 2;
          pdf.setFillColor(232, 240, 234);
          pdf.roundedRect(margen, y, ancho, 3, 1.5, 1.5, "F");
          pdf.setFillColor(...verde);
          pdf.roundedRect(margen, y, ancho * Math.max(0, Math.min(1, fila.valor / maximo)), 3, 1.5, 1.5, "F");
          y += 6;
        });
        y += 2;
      };

      encabezadoPagina();
      pdf.setTextColor(...tinta);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(22);
      pdf.text("Analítica de datos", margen, y + 8);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      pdf.setTextColor(...gris);
      pdf.text("Resumen ejecutivo del comportamiento del sistema", margen, y + 15);
      y += 26;
      texto(`Período analizado: ${periodo.desde} - ${periodo.hasta}`, 9, true);
      texto(`Comparación: ${dashboard.periodoAnterior.desde} - ${dashboard.periodoAnterior.hasta}`, 8, false, gris);

      seccion("Indicadores principales");
      tarjeta(margen, "Reservas confirmadas", numero(dashboard.indicadores.reservas), cambio(dashboard.comparacion.reservas.variacionPorcentual), verde);
      tarjeta(margen + 91, "Ingresos pagados", moneda(dashboard.indicadores.ingresos), cambio(dashboard.comparacion.ingresos.variacionPorcentual), [54, 92, 124]);
      y += 31;
      tarjeta(margen, "Cancelaciones", `${numero(dashboard.tasas.cancelacion)}%`, `${numero(dashboard.indicadores.canceladas)} reservas`, [176, 78, 69]);
      tarjeta(margen + 91, "Pagos convertidos", `${numero(dashboard.tasas.aprobacionPagos)}%`, "Pagos aprobados", [153, 111, 43]);
      y += 31;

      seccion("Resumen del período");
      texto(dashboard.comparacion.reservas.variacionPorcentual === null
        ? "No hay un período anterior con datos comparables."
        : `La actividad ${dashboard.comparacion.reservas.variacionPorcentual >= 0 ? "aumentó" : "disminuyó"} ${numero(Math.abs(dashboard.comparacion.reservas.variacionPorcentual))}% frente al período anterior.`, 10, true);
      texto(`Cancha con mayor demanda: ${canchaPrincipal}`, 8);
      texto(`Día con más reservas: ${diaPrincipal?.fecha ? String(diaPrincipal.fecha).slice(0, 10) : "sin datos"}`, 8);
      texto(`Ingreso promedio por reserva: ${moneda(promedioReserva)}`, 8);

      seccion("Proyección de corto plazo", `Tendencia: ${predictivos.tendencia.direccion.toLowerCase()}`);
      texto(`Reservas esperadas: ${numero(predictivos.demandaFutura.reservasEstimadas)} en los próximos 7 días`, 9, true, verde);
      texto(`Ingresos esperados: ${moneda(predictivos.proyeccionIngresos.ingresosEstimados)} en los próximos 7 días`, 9, true, [54, 92, 124]);
      texto(`Confianza: ${predictivos.confianza.toLowerCase()} | Variación de demanda: ${predictivos.tendencia.reservas === null ? "sin comparación" : `${numero(Math.abs(predictivos.tendencia.reservas))}%`}`, 8, false, gris);
      texto(`Dispersión de precios actuales: ${Math.round((Number(predictivos.indicadorCambioPrecio.indiceVariacionPrecios) || 0) * 100)}%`, 8, false, gris);

      if (clientes) {
        seccion("Clientes");
        texto(`Activos: ${numero(clientes.clientesActivos)} | Nuevos: ${numero(clientes.clientesNuevos)} | Recurrentes: ${numero(clientes.clientesRecurrentes)} | Reservas: ${numero(clientes.totalReservas)}`, 9, true);
      }

      barras("Actividad diaria", actividad.map((fila) => ({ etiqueta: String(fila.fecha ?? "").slice(0, 10) || "-", valor: Number(fila.cantidad) || 0 })));
      barras("Reservas por estado", reservas.map((fila) => ({ etiqueta: fila.estado ?? "-", valor: Number(fila.cantidad) || 0 })));
      barras("Pagos por estado", (pagos?.datos ?? []).map((fila) => ({ etiqueta: fila.estado ?? "-", valor: Number(fila.cantidad) || 0, detalle: moneda(fila.monto) })));
      barras("Reservas por cancha", canchas.map((fila) => ({ etiqueta: fila.cancha ?? "-", valor: Number(fila.reservas) || 0, detalle: moneda(fila.ingresos) })));

      seccion("Notas metodológicas");
      texto("Las cifras históricas usan los registros disponibles. Las proyecciones usan promedios simples y no garantizan resultados futuros. Los pagos corresponden al simulador del sistema.", 8, false, gris);
      pdf.save(`analitica-${periodo.desde}-${periodo.hasta}.pdf`);
    } catch {
      setError("No se pudo generar el PDF de analítica.");
    } finally {
      setExportando(false);
    }
  }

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
          <div className={styles.headerActions}>
            <form className={styles.filters} onSubmit={(event) => { event.preventDefault(); if (desde && hasta && desde <= hasta) setPeriodo({ desde, hasta }); else setError("Selecciona un rango válido: la fecha inicial no puede ser posterior a la final."); }}>
              <label>Desde<input type="date" value={desde} max={hasta || undefined} onChange={(event) => setDesde(event.target.value)} /></label>
              <label>Hasta<input type="date" value={hasta} min={desde || undefined} onChange={(event) => setHasta(event.target.value)} /></label>
              <button className={styles.updateButton} type="submit" disabled={loading || !desde || !hasta || desde > hasta}>
                {loading ? "Actualizando…" : "Actualizar"}
              </button>
            </form>
            <button className={styles.exportButton} type="button" onClick={() => void exportarPdf()} disabled={loading || exportando || !dashboard || !predictivos}>
              {exportando ? "Generando PDF…" : "Exportar PDF"}
            </button>
          </div>
        </div>

        {error && <div className={styles.error} role="alert"><span>{error}</span><button type="button" onClick={() => void cargarAnalitica()}>Reintentar</button></div>}

        {loading && <div className={styles.loading} role="status" aria-live="polite">Cargando indicadores y estadísticas…</div>}

        {!loading && dashboard && (
          <>
            <section className={styles.kpiGrid} aria-label="Indicadores principales">
              <TarjetaIndicador etiqueta="Reservas confirmadas" valor={numero(dashboard.indicadores.reservas)} detalle={`${cambio(dashboard.comparacion.reservas.variacionPorcentual)} frente al período anterior`} />
              <TarjetaIndicador etiqueta="Ingresos pagados" valor={moneda(dashboard.indicadores.ingresos)} detalle={`${cambio(dashboard.comparacion.ingresos.variacionPorcentual)} vs. período anterior`} />
              <TarjetaIndicador etiqueta="Cancelaciones" valor={`${numero(dashboard.tasas.cancelacion)}%`} detalle={`${numero(dashboard.indicadores.canceladas)} reservas canceladas`} />
              <TarjetaIndicador etiqueta="Pagos convertidos" valor={`${numero(dashboard.tasas.aprobacionPagos)}%`} detalle="Pagos aprobados del período" />
            </section>

            <section className={styles.insights} aria-labelledby="insights-title">
              <div className={styles.sectionHeading}>
                <div><p className={styles.eyebrow}>LECTURA DEL PERÍODO</p><h2 id="insights-title">Resumen del período</h2></div>
                <span className={styles.periodTag}>{dashboard.periodoAnterior.desde} — {dashboard.periodoAnterior.hasta}</span>
              </div>
              <p className={styles.summaryText}>
                {dashboard.comparacion.reservas.variacionPorcentual === null
                  ? "No hay un período anterior con datos comparables."
                  : `La actividad ${dashboard.comparacion.reservas.variacionPorcentual >= 0 ? "aumentó" : "disminuyó"} ${numero(Math.abs(dashboard.comparacion.reservas.variacionPorcentual))}% frente al período anterior.`}
              </p>
              <div className={styles.insightGrid}>
                <div className={styles.insight}><strong>{canchaPrincipal}</strong><span>cancha con mayor demanda.</span></div>
                <div className={styles.insight}><strong>{dashboard.tasas.cancelacion > 10 ? "Revisar cancelaciones" : "Cancelaciones controladas"}</strong><span>{numero(dashboard.tasas.cancelacion)}% del total creado.</span></div>
                <div className={styles.insight}><strong>{dashboard.tasas.aprobacionPagos >= 80 ? "Conversión saludable" : "Pagos por revisar"}</strong><span>{numero(dashboard.tasas.aprobacionPagos)}% fueron aprobados.</span></div>
                <div className={styles.insight}><strong>{numero(dashboard.indicadores.usuarios)}</strong><span>usuarios registrados · {numero(dashboard.indicadores.canchasDisponibles)} canchas disponibles.</span></div>
              </div>
            </section>

            <section className={styles.forecast} aria-labelledby="forecast-title">
              <div className={styles.sectionHeading}>
                <div><p className={styles.eyebrow}>ESTIMACIONES</p><h2 id="forecast-title">Proyección de corto plazo</h2></div>
                <span className={styles.periodTag}>{predictivos?.tendencia.direccion ?? "Sin tendencia"}</span>
              </div>
              {predictivos ? (
                <>
                  <div className={styles.forecastGrid}>
                    <article className={`${styles.forecastCard} ${styles.forecastGreen}`}>
                      <span>Reservas esperadas</span><strong>{numero(predictivos.demandaFutura?.reservasEstimadas)}</strong><small>En los próximos 7 días</small>
                    </article>
                    <article className={`${styles.forecastCard} ${styles.forecastBlue}`}>
                      <span>Ingresos esperados</span><strong>{moneda(predictivos.proyeccionIngresos?.ingresosEstimados)}</strong><small>En los próximos 7 días</small>
                    </article>
                    <article className={`${styles.forecastCard} ${styles.forecastGold}`}>
                      <span>Confianza</span><strong>{predictivos.confianza.toLowerCase()}</strong><small>Según la cantidad de datos disponibles</small>
                    </article>
                  </div>
                  <div className={styles.forecastMeta}><span><strong>Tendencia:</strong> {predictivos.tendencia.direccion.toLowerCase()}</span><span><strong>Variación:</strong> {predictivos.tendencia.reservas === null ? "sin comparación" : `${numero(Math.abs(predictivos.tendencia.reservas))}%`}</span></div>
                </>
              ) : <p className={styles.empty}>No se pudieron cargar las estimaciones.</p>}
            </section>

            <section className={styles.detailSection} aria-labelledby="details-title">
              <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>DETALLE</p><h2 id="details-title">Comportamiento del sistema</h2></div><span className={styles.panelUnit}>Datos del período</span></div>
              <div className={styles.statsGrid} aria-label="Estadísticas">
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
                    <div><strong>{numero(clientes.clientesNuevos)}</strong><span>clientes nuevos</span></div>
                    <div><strong>{numero(clientes.clientesRecurrentes)}</strong><span>clientes recurrentes</span></div>
                  </div>
                ) : <p className={styles.empty}>No se pudieron cargar las estadísticas de clientes.</p>}
              </article>
              <article className={styles.panel}>
                <div className={styles.panelHeading}><div><p className={styles.eyebrow}>CANCHAS</p><h2>Reservas por cancha</h2></div><span className={styles.panelUnit}>reservas</span></div>
                <Barras etiqueta="Reservas por cancha" filas={canchas.map((fila) => ({ etiqueta: fila.cancha ?? '—', valor: Number(fila.reservas) || 0 }))} vacio="No hay canchas o reservas para este período." />
                {!!canchas.length && <div className={styles.dataFootnote}>Ingresos pagados por cancha: {canchas.map((fila) => `${fila.cancha ?? '—'}: ${moneda(fila.ingresos)}`).join(" · ")}</div>}
              </article>
              </div>
            </section>
            <section className={styles.conclusions} aria-labelledby="conclusions-title">
              <p className={styles.eyebrow}>CONCLUSIONES</p>
              <h2 id="conclusions-title">Qué está ocurriendo</h2>
              <ul>
                <li>Cancha con mayor demanda: <strong>{canchaPrincipal}</strong>.</li>
                <li>Día con más reservas: <strong>{diaPrincipal?.fecha ? String(diaPrincipal.fecha).slice(0, 10) : "sin datos"}</strong>.</li>
                <li>Ingreso promedio por reserva: <strong>{moneda(promedioReserva)}</strong>.</li>
                <li>{dashboard.tasas.cancelacion > 10 ? "Conviene revisar el nivel de cancelaciones del período." : "La tasa de cancelación se mantiene controlada."}</li>
              </ul>
            </section>
            <details className={styles.methodology}>
              <summary>Notas metodológicas</summary>
              <p>Las cifras históricas usan los registros disponibles. Los pagos provienen de un simulador. Las proyecciones usan promedios simples y no garantizan resultados futuros.</p>
            </details>
          </>
        )}
      </div>
    </main>
  );
}
