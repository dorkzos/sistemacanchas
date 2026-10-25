"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PagosService, PagoApi, ReservaPagoApi } from "@/services/api";

const METODO_INICIAL = "QR";
const ESTADOS = ["PENDIENTE", "APROBADO", "RECHAZADO", "ERROR"];
const formatoBs = (valor: number) => `Bs. ${valor.toFixed(2)}`;

function montoReserva(reserva: ReservaPagoApi): number {
  return Number((reserva.detalles ?? []).reduce((suma, detalle) => suma + Number(detalle.subtotal ?? 0), 0).toFixed(2));
}

function fecha(valor?: string): string {
  return valor ? new Date(valor).toLocaleDateString("es-BO") : "—";
}

export default function PagosPage() {
  const router = useRouter();
  const [rol, setRol] = useState("CLIENTE");
  const [pagos, setPagos] = useState<PagoApi[]>([]);
  const [reservas, setReservas] = useState<ReservaPagoApi[]>([]);
  const [metodos, setMetodos] = useState<string[]>([METODO_INICIAL]);
  const [saldo, setSaldo] = useState<{ pendingBalance: number; pendingReservations: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [descargandoPdf, setDescargandoPdf] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [ultimoPago, setUltimoPago] = useState<number | null>(null);
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [estadoFiltro, setEstadoFiltro] = useState("");
  const [metodoFiltro, setMetodoFiltro] = useState("");
  const [buscar, setBuscar] = useState("");
  const [ordenarPor, setOrdenarPor] = useState("fecha");
  const [direccion, setDireccion] = useState("DESC");
  const [pagina, setPagina] = useState(1);
  const [totalPaginas, setTotalPaginas] = useState(1);
  const [total, setTotal] = useState(0);
  const [indicadores, setIndicadores] = useState<Array<{ estado: string; cantidad: number; monto: number }>>([]);
  const [conciliacion, setConciliacion] = useState<{ consistente: boolean; pagosAprobadosSinReservaConfirmada: unknown[]; reservasConfirmadasSinPagoAprobado: unknown[]; pagosPendientesSinResolver: unknown[] } | null>(null);
  const [form, setForm] = useState({ reserva: "", metodo: METODO_INICIAL });

  const filtros = (numeroPagina = pagina, limite = 10) => ({
    desde, hasta, estado: estadoFiltro, metodo: metodoFiltro, buscar,
    ordenarPor, direccion, pagina: numeroPagina, limite,
  });

  async function cargar(actualRol: string) {
    try {
      setLoading(true);
      setError("");
      const [historial, opciones] = await Promise.all([
        PagosService.historial(filtros(1)),
        PagosService.metodos(),
      ]);
      setPagos(historial.items);
      setPagina(historial.pagina);
      setTotal(historial.total);
      setTotalPaginas(historial.totalPaginas);
      setMetodos(opciones.length ? opciones : [METODO_INICIAL]);
      if (actualRol === "CLIENTE") {
        const [pendientes, balance] = await Promise.all([PagosService.pendientes(), PagosService.saldo()]);
        setReservas(pendientes);
        setSaldo(balance);
      } else {
        setReservas([]);
        setSaldo(null);
        setIndicadores(await PagosService.indicadores());
        setConciliacion(await PagosService.conciliacion());
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los pagos.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const token = window.localStorage.getItem("access_token") ?? window.localStorage.getItem("token");
    const raw = window.localStorage.getItem("usuario");
    if (!token || !raw) {
      router.replace("/login");
      return;
    }
    try {
      const usuario = JSON.parse(raw) as { rol?: string };
      const actualRol = usuario.rol ?? "CLIENTE";
      setRol(actualRol);
      void cargar(actualRol);
    } catch {
      window.localStorage.removeItem("usuario");
      window.localStorage.removeItem("access_token");
      router.replace("/login");
    }
  // La carga inicial se ejecuta una sola vez después de validar la sesión local.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  async function registrar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.reserva) {
      setError("Selecciona una reserva pendiente de pago.");
      return;
    }
    const seleccionada = reservas.find((reserva) => reserva.id_reserva === Number(form.reserva));
    if (!window.confirm(`Confirma los datos antes de pagar:\n\nReserva #${form.reserva}\nMonto: ${formatoBs(seleccionada ? montoReserva(seleccionada) : 0)}\nMétodo: ${form.metodo}`)) return;
    try {
      setEnviando(true);
      setError("");
      setMensaje("");
      setUltimoPago(null);
      const resultado = await PagosService.crear({ id_reserva: Number(form.reserva), metodo: form.metodo });
      if (resultado.estado === "APROBADO") {
        setMensaje("Pago aprobado. La reserva quedó confirmada y se generó el comprobante.");
        setUltimoPago(resultado.id_pago);
      } else if (resultado.estado === "RECHAZADO") {
        setMensaje("El pago fue rechazado. La reserva sigue pendiente y puedes volver a intentarlo.");
      } else {
        setMensaje("No se pudo procesar el pago. La reserva sigue pendiente y puedes volver a intentarlo.");
      }
      setForm({ reserva: "", metodo: metodos[0] ?? METODO_INICIAL });
      await cargar(rol);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo registrar el pago.");
    } finally {
      setEnviando(false);
    }
  }

  async function filtrar() {
    try {
      setLoading(true);
      setError("");
      const resultado = await PagosService.historial(filtros(1));
      setPagos(resultado.items);
      setPagina(resultado.pagina);
      setTotal(resultado.total);
      setTotalPaginas(resultado.totalPaginas);
      if (rol !== "CLIENTE") setIndicadores(await PagosService.indicadores(filtros(1)));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo filtrar el historial.");
    } finally {
      setLoading(false);
    }
  }

  async function descargarHistorialPdf() {
    if (pagos.length === 0) {
      setError("No hay pagos para descargar con los filtros actuales.");
      return;
    }

    try {
      setDescargandoPdf(true);
      setError("");
      const pagosPdf: PagoApi[] = [];
      let pagina = 1;
      let total = 0;
      do {
        const resultado = await PagosService.historial(filtros(pagina, 50));
        pagosPdf.push(...resultado.items);
        total = resultado.total;
        pagina += 1;
      } while (pagosPdf.length < total);

      if (pagosPdf.length === 0) {
        setError("No hay pagos para descargar con los filtros actuales.");
        return;
      }

      const { jsPDF } = await import("jspdf");
      const documento = new jsPDF({ unit: "mm", format: "a4" });
      const margen = 14;
      const altoPagina = documento.internal.pageSize.getHeight();
      const columnas = [margen, 32, 55, 82, 113, 142];
      let y = 18;

      const encabezado = () => {
        documento.setFont("helvetica", "bold");
        documento.setFontSize(16);
        documento.text("Historial de pagos", margen, y);
        y += 7;
        documento.setFont("helvetica", "normal");
        documento.setFontSize(9);
        documento.text(`Generado: ${new Date().toLocaleString("es-BO")}`, margen, y);
        y += 5;
        const resumenFiltros = `Filtros: ${desde || "inicio"} a ${hasta || "hoy"} | Estado: ${estadoFiltro || "todos"} | Metodo: ${metodoFiltro || "todos"}`;
        documento.text(resumenFiltros, margen, y);
        y += 8;
        documento.setFont("helvetica", "bold");
        ["Pago", "Reserva", "Monto", "Metodo", "Estado", "Fecha"].forEach((titulo, indice) => documento.text(titulo, columnas[indice], y));
        y += 2;
        documento.line(margen, y, 196, y);
        y += 5;
        documento.setFont("helvetica", "normal");
      };

      encabezado();
      for (const pago of pagosPdf) {
        if (y > altoPagina - 16) {
          documento.addPage();
          y = 18;
          encabezado();
        }
        const valores = [
          `#${pago.id_pago}`,
          `#${pago.reserva?.id_reserva ?? "-"}`,
          formatoBs(Number(pago.monto ?? 0)),
          pago.metodo ?? "-",
          pago.estado ?? "-",
          fecha(pago.fechaPago),
        ];
        valores.forEach((valor, indice) => documento.text(String(valor), columnas[indice], y));
        y += 7;
      }

      documento.save(`historial-pagos-${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch {
      setError("No se pudo generar el PDF del historial.");
    } finally {
      setDescargandoPdf(false);
    }
  }

  async function cambiarPagina(nuevaPagina: number) {
    if (nuevaPagina < 1 || nuevaPagina > totalPaginas) return;
    try {
      setLoading(true);
      const resultado = await PagosService.historial(filtros(nuevaPagina));
      setPagos(resultado.items);
      setPagina(resultado.pagina);
      setTotal(resultado.total);
      setTotalPaginas(resultado.totalPaginas);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo cambiar de página.");
    } finally {
      setLoading(false);
    }
  }

  async function copiar(texto?: string) {
    if (!texto) return;
    await navigator.clipboard.writeText(texto);
    setMensaje("Referencia copiada al portapapeles.");
  }

  const inputStyle = { display: "block", width: "100%", padding: 9, marginTop: 5, border: "1px solid #b7d7c4", borderRadius: 7 };

  return (
    <main style={{ minHeight: "100vh", background: "#f8fafc" }}>
      <header style={{ background: "#198754", color: "white", padding: "16px 32px", fontWeight: 700 }}>Sistema de Reservas</header>
      <div style={{ maxWidth: 1180, margin: "0 auto", padding: 32 }}>
        <Link href="/portal" style={{ color: "#146c43" }}>← Volver al portal</Link>
        <h1 style={{ color: "#173525", margin: "20px 0 5px" }}>{rol === "CLIENTE" ? "Mis pagos" : "Gestión de pagos"}</h1>
        <p style={{ color: "#64748b", marginTop: 0 }}>Consulta los estados, saldos y comprobantes asociados a las reservas.</p>

        {error && <div role="alert" style={{ background: "#fff1f2", border: "1px solid #fecdd3", color: "#9f1239", padding: "12px 16px", borderRadius: 8, margin: "18px 0" }}>⚠️ {error}</div>}
        {mensaje && <div role="status" style={{ background: "#ecfdf5", border: "1px solid #bbf7d0", color: "#166534", padding: "12px 16px", borderRadius: 8, margin: "18px 0" }}>
          {mensaje}{ultimoPago && <span> <Link href={`/pagos/${ultimoPago}/comprobante`} style={{ textDecoration: "underline", fontWeight: 700 }}>Ver comprobante</Link></span>}
        </div>}

        {saldo && <section aria-label="Saldo pendiente" style={{ display: "flex", flexWrap: "wrap", gap: 24, background: "white", border: "1px solid #d8eee0", borderRadius: 10, padding: 18, margin: "20px 0" }}>
          <div><span style={{ display: "block", color: "#64748b", fontSize: 13 }}>Saldo pendiente</span><strong style={{ color: "#14532d", fontSize: 21 }}>{formatoBs(saldo.pendingBalance)}</strong></div>
          <div><span style={{ display: "block", color: "#64748b", fontSize: 13 }}>Reservas pendientes</span><strong style={{ color: "#14532d", fontSize: 21 }}>{saldo.pendingReservations}</strong></div>
          {saldo.pendingBalance === 0 && <p role="status" style={{ flexBasis: "100%", color: "#166534", margin: 0 }}>No tienes saldo pendiente.</p>}
        </section>}

        {rol !== "CLIENTE" && indicadores.length > 0 && <section aria-label="Indicadores de pagos" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 14, margin: "20px 0" }}>
          {indicadores.map((item) => <div key={item.estado} style={{ background: "white", border: "1px solid #d8eee0", borderRadius: 10, padding: 16 }}><span style={{ color: "#64748b", fontSize: 13 }}>{item.estado}</span><strong style={{ display: "block", color: "#14532d", fontSize: 20 }}>{item.cantidad} · {formatoBs(item.monto)}</strong></div>)}
        </section>}
        {rol !== "CLIENTE" && conciliacion && <section aria-label="Conciliación de pagos" style={{ background: conciliacion.consistente ? "#ecfdf5" : "#fff7ed", border: `1px solid ${conciliacion.consistente ? "#bbf7d0" : "#fed7aa"}`, borderRadius: 10, padding: 16, margin: "20px 0" }}><strong>{conciliacion.consistente ? "Conciliación correcta" : "Existen operaciones que requieren revisión"}</strong><p style={{ marginBottom: 0 }}>Pagos sin reserva confirmada: {conciliacion.pagosAprobadosSinReservaConfirmada.length} · Reservas sin pago aprobado: {conciliacion.reservasConfirmadasSinPagoAprobado.length} · Pagos pendientes antiguos: {conciliacion.pagosPendientesSinResolver.length}</p></section>}

        {rol === "CLIENTE" && <form onSubmit={registrar} style={{ background: "white", border: "1px solid #d8eee0", borderRadius: 10, padding: 20, margin: "22px 0", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 14, alignItems: "end" }}>
          <label style={{ color: "#365b47", fontSize: 13 }}>Reserva pendiente
            <select value={form.reserva} onChange={(event) => setForm({ ...form, reserva: event.target.value })} required style={inputStyle}>
              <option value="">Selecciona…</option>
              {reservas.map((reserva) => <option key={reserva.id_reserva} value={reserva.id_reserva}>Reserva #{reserva.id_reserva} · {formatoBs(montoReserva(reserva))} · {fecha(reserva.fecha_reserva)}</option>)}
            </select>
          </label>
          <label style={{ color: "#365b47", fontSize: 13 }}>Método de pago
            <select value={form.metodo} onChange={(event) => setForm({ ...form, metodo: event.target.value })} style={inputStyle}>
              {metodos.map((metodo) => <option key={metodo} value={metodo}>{metodo}</option>)}
            </select>
          </label>
          <div style={{ color: "#64748b", fontSize: 13 }}>El monto se calcula en el servidor desde los detalles de la reserva.</div>
          <button type="submit" disabled={enviando || reservas.length === 0} style={{ background: enviando ? "#6b9d80" : "#198754", color: "white", border: 0, borderRadius: 7, padding: "10px 16px", fontWeight: 700, cursor: enviando ? "wait" : "pointer" }}>
            {enviando ? "Procesando…" : "Pagar reserva"}
          </button>
          {reservas.length === 0 && <p style={{ gridColumn: "1 / -1", color: "#64748b", margin: 0 }}>No tienes reservas pendientes de pago.</p>}
        </form>}

        <section aria-label="Filtros del historial" style={{ background: "white", border: "1px solid #d8eee0", borderRadius: 10, padding: 18, margin: "20px 0", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 12, alignItems: "end" }}>
          <label style={{ color: "#365b47", fontSize: 13 }}>Buscar<input type="search" value={buscar} onChange={(event) => setBuscar(event.target.value)} placeholder="Pago, reserva o referencia" maxLength={100} style={inputStyle} /></label>
          <label style={{ color: "#365b47", fontSize: 13 }}>Desde<input type="date" value={desde} onChange={(event) => setDesde(event.target.value)} style={inputStyle} /></label>
          <label style={{ color: "#365b47", fontSize: 13 }}>Hasta<input type="date" value={hasta} onChange={(event) => setHasta(event.target.value)} style={inputStyle} /></label>
          <label style={{ color: "#365b47", fontSize: 13 }}>Estado<select value={estadoFiltro} onChange={(event) => setEstadoFiltro(event.target.value)} style={inputStyle}><option value="">Todos</option>{ESTADOS.map((estado) => <option key={estado}>{estado}</option>)}</select></label>
          <label style={{ color: "#365b47", fontSize: 13 }}>Método<select value={metodoFiltro} onChange={(event) => setMetodoFiltro(event.target.value)} style={inputStyle}><option value="">Todos</option>{metodos.map((metodo) => <option key={metodo}>{metodo}</option>)}</select></label>
          <label style={{ color: "#365b47", fontSize: 13 }}>Ordenar por<select value={ordenarPor} onChange={(event) => setOrdenarPor(event.target.value)} style={inputStyle}><option value="fecha">Fecha</option><option value="monto">Monto</option><option value="estado">Estado</option></select></label>
          <label style={{ color: "#365b47", fontSize: 13 }}>Dirección<select value={direccion} onChange={(event) => setDireccion(event.target.value)} style={inputStyle}><option value="DESC">Descendente</option><option value="ASC">Ascendente</option></select></label>
          <button type="button" onClick={() => void filtrar()} style={{ background: "white", color: "#146c43", border: "1px solid #198754", borderRadius: 7, padding: "10px 16px", fontWeight: 700 }}>Filtrar historial</button>
          <button type="button" onClick={() => { setDesde(""); setHasta(""); setEstadoFiltro(""); setMetodoFiltro(""); setBuscar(""); setOrdenarPor("fecha"); setDireccion("DESC"); setPagina(1); window.location.reload(); }} style={{ background: "transparent", color: "#64748b", border: "1px solid #cbd5e1", borderRadius: 7, padding: "10px 16px" }}>Limpiar filtros</button>
          <button type="button" onClick={() => void descargarHistorialPdf()} disabled={descargandoPdf || pagos.length === 0} style={{ background: "#146c43", color: "white", border: 0, borderRadius: 7, padding: "10px 16px", fontWeight: 700, cursor: descargandoPdf ? "wait" : "pointer", opacity: pagos.length === 0 ? 0.55 : 1 }}>{descargandoPdf ? "Generando PDF…" : "Descargar historial PDF"}</button>
        </section>

        {loading ? <div style={{ background: "white", padding: 24, borderRadius: 10, color: "#64748b" }}>Cargando pagos…</div> : <div style={{ background: "white", borderRadius: 10, overflowX: "auto", boxShadow: "0 1px 3px rgba(0,0,0,.06)" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr style={{ background: "#eaf6ee", textAlign: "left" }}>{["Pago", "Reserva y cancha", "Monto", "Método", "Estado", "Fecha", "Referencia", "Acciones"].map((item) => <th key={item} style={{ padding: "13px 15px", color: "#14532d" }}>{item}</th>)}</tr></thead>
            <tbody>
              {pagos.map((pago) => <tr key={pago.id_pago} style={{ borderTop: "1px solid #e2e8f0" }}>
                <td style={{ padding: "13px 15px" }}>#{pago.id_pago}</td>
                <td style={{ padding: "13px 15px" }}>#{pago.reserva?.id_reserva ?? "—"}<span style={{ display: "block", color: "#64748b", fontSize: 12 }}>{pago.reserva?.detalles?.[0]?.cancha?.nombreCancha ?? "Sin detalle"}</span></td>
                <td style={{ padding: "13px 15px" }}>{formatoBs(Number(pago.monto ?? 0))}</td>
                <td style={{ padding: "13px 15px" }}>{pago.metodo ?? "—"}</td>
                <td style={{ padding: "13px 15px" }}>{pago.estado ?? "—"}</td>
                <td style={{ padding: "13px 15px" }}>{fecha(pago.fechaPago)}</td>
                <td style={{ padding: "13px 15px" }}>{pago.referenciaPago ? <button type="button" onClick={() => void copiar(pago.referenciaPago)} title="Copiar referencia" style={{ border: 0, background: "transparent", color: "#146c43", textDecoration: "underline", cursor: "pointer" }}>{pago.referenciaPago.slice(0, 14)}…</button> : "—"}</td>
                <td style={{ padding: "13px 15px" }}>{pago.estado === "APROBADO" ? <Link href={`/pagos/${pago.id_pago}/comprobante`} style={{ color: "#146c43", textDecoration: "underline" }}>Ver / descargar</Link> : rol === "CLIENTE" && pago.reserva?.id_reserva && reservas.some((item) => item.id_reserva === pago.reserva?.id_reserva) ? <button type="button" onClick={() => { setForm({ reserva: String(pago.reserva?.id_reserva), metodo: pago.metodo ?? METODO_INICIAL }); window.scrollTo({ top: 0, behavior: "smooth" }); }} style={{ border: 0, background: "transparent", color: "#146c43", textDecoration: "underline", cursor: "pointer" }}>Reintentar</button> : null}</td>
              </tr>)}
              {pagos.length === 0 && <tr><td colSpan={8} style={{ padding: 28, textAlign: "center", color: "#64748b" }}>No hay pagos para mostrar.</td></tr>}
            </tbody>
          </table>
        </div>}
        {!loading && total > 0 && <nav aria-label="Paginación del historial" style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 12, marginTop: 18 }}><button type="button" disabled={pagina <= 1} onClick={() => void cambiarPagina(pagina - 1)} style={{ padding: "8px 14px" }}>Anterior</button><span>Página {pagina} de {totalPaginas} · {total} pagos</span><button type="button" disabled={pagina >= totalPaginas} onClick={() => void cambiarPagina(pagina + 1)} style={{ padding: "8px 14px" }}>Siguiente</button></nav>}
      </div>
    </main>
  );
}
