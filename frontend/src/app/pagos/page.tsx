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
  const [form, setForm] = useState({ reserva: "", metodo: METODO_INICIAL });

  async function cargar(actualRol: string) {
    try {
      setLoading(true);
      setError("");
      const [historial, opciones] = await Promise.all([
        PagosService.listar<PagoApi>(),
        PagosService.metodos(),
      ]);
      setPagos(historial);
      setMetodos(opciones.length ? opciones : [METODO_INICIAL]);
      if (actualRol === "CLIENTE") {
        const [pendientes, balance] = await Promise.all([PagosService.pendientes(), PagosService.saldo()]);
        setReservas(pendientes);
        setSaldo(balance);
      } else {
        setReservas([]);
        setSaldo(null);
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
  }, [router]);

  async function registrar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.reserva) {
      setError("Selecciona una reserva pendiente de pago.");
      return;
    }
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
      const resultado = await PagosService.historial({ desde, hasta, estado: estadoFiltro, pagina: 1, limite: 50 });
      setPagos(resultado.items);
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
        const resultado = await PagosService.historial({ desde, hasta, estado: estadoFiltro, pagina, limite: 50 });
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
        const filtros = `Filtros: ${desde || "inicio"} a ${hasta || "hoy"} | Estado: ${estadoFiltro || "todos"}`;
        documento.text(filtros, margen, y);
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
          <label style={{ color: "#365b47", fontSize: 13 }}>Desde<input type="date" value={desde} onChange={(event) => setDesde(event.target.value)} style={inputStyle} /></label>
          <label style={{ color: "#365b47", fontSize: 13 }}>Hasta<input type="date" value={hasta} onChange={(event) => setHasta(event.target.value)} style={inputStyle} /></label>
          <label style={{ color: "#365b47", fontSize: 13 }}>Estado<select value={estadoFiltro} onChange={(event) => setEstadoFiltro(event.target.value)} style={inputStyle}><option value="">Todos</option>{ESTADOS.map((estado) => <option key={estado}>{estado}</option>)}</select></label>
          <button type="button" onClick={() => void filtrar()} style={{ background: "white", color: "#146c43", border: "1px solid #198754", borderRadius: 7, padding: "10px 16px", fontWeight: 700 }}>Filtrar historial</button>
          <button type="button" onClick={() => { setDesde(""); setHasta(""); setEstadoFiltro(""); void cargar(rol); }} style={{ background: "transparent", color: "#64748b", border: "1px solid #cbd5e1", borderRadius: 7, padding: "10px 16px" }}>Limpiar filtros</button>
          <button type="button" onClick={() => void descargarHistorialPdf()} disabled={descargandoPdf || pagos.length === 0} style={{ background: "#146c43", color: "white", border: 0, borderRadius: 7, padding: "10px 16px", fontWeight: 700, cursor: descargandoPdf ? "wait" : "pointer", opacity: pagos.length === 0 ? 0.55 : 1 }}>{descargandoPdf ? "Generando PDF…" : "Descargar historial PDF"}</button>
        </section>

        {loading ? <div style={{ background: "white", padding: 24, borderRadius: 10, color: "#64748b" }}>Cargando pagos…</div> : <div style={{ background: "white", borderRadius: 10, overflowX: "auto", boxShadow: "0 1px 3px rgba(0,0,0,.06)" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr style={{ background: "#eaf6ee", textAlign: "left" }}>{["Pago", "Reserva", "Monto", "Método", "Estado", "Fecha", "Comprobante"].map((item) => <th key={item} style={{ padding: "13px 15px", color: "#14532d" }}>{item}</th>)}</tr></thead>
            <tbody>
              {pagos.map((pago) => <tr key={pago.id_pago} style={{ borderTop: "1px solid #e2e8f0" }}>
                <td style={{ padding: "13px 15px" }}>#{pago.id_pago}</td>
                <td style={{ padding: "13px 15px" }}>#{pago.reserva?.id_reserva ?? "—"}</td>
                <td style={{ padding: "13px 15px" }}>{formatoBs(Number(pago.monto ?? 0))}</td>
                <td style={{ padding: "13px 15px" }}>{pago.metodo ?? "—"}</td>
                <td style={{ padding: "13px 15px" }}>{pago.estado ?? "—"}</td>
                <td style={{ padding: "13px 15px" }}>{fecha(pago.fechaPago)}</td>
                <td style={{ padding: "13px 15px" }}>{pago.estado === "APROBADO" && <Link href={`/pagos/${pago.id_pago}/comprobante`} style={{ color: "#146c43", textDecoration: "underline" }}>Ver / imprimir</Link>}</td>
              </tr>)}
              {pagos.length === 0 && <tr><td colSpan={7} style={{ padding: 28, textAlign: "center", color: "#64748b" }}>No hay pagos para mostrar.</td></tr>}
            </tbody>
          </table>
        </div>}
      </div>
    </main>
  );
}
