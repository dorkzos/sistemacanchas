"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PagosService, PagoApi, PagoNuevoApi, ReservaPagoApi } from "@/services/api";

const METODO_INICIAL = "QR";
const ESTADOS = ["PENDIENTE", "APROBADO", "RECHAZADO", "ERROR"];
const formatoBs = (valor: number) => `Bs. ${valor.toFixed(2)}`;

function montoReserva(reserva: ReservaPagoApi): number {
  if (reserva.total !== undefined && reserva.total !== null) return Number(reserva.total);
  return Number((reserva.detalles ?? []).reduce((suma, detalle) => suma + Number(detalle.subtotal ?? 0), 0).toFixed(2));
}

function fecha(valor?: string | null): string {
  if (!valor) return "—";
  const texto = valor.slice(0, 10);
  const [anio, mes, dia] = texto.split("-").map(Number);
  if (!anio || !mes || !dia) return new Date(valor).toLocaleDateString("es-BO");
  return new Date(anio, mes - 1, dia).toLocaleDateString("es-BO");
}

function fechaHora(valor?: string | null): string {
  return valor ? new Date(valor).toLocaleString("es-BO", { dateStyle: "short", timeStyle: "short" }) : "—";
}

function pagoInfo(estado?: string | null) {
  const valores: Record<string, { etiqueta: string; fondo: string; color: string; borde: string }> = {
    PENDIENTE: { etiqueta: "Pendiente", fondo: "#fff7ed", color: "#9a3412", borde: "#fed7aa" },
    APROBADO: { etiqueta: "Aprobado", fondo: "#ecfdf5", color: "#166534", borde: "#bbf7d0" },
    RECHAZADO: { etiqueta: "Rechazado", fondo: "#fff1f2", color: "#be123c", borde: "#fecdd3" },
    ERROR: { etiqueta: "Error", fondo: "#f1f5f9", color: "#475569", borde: "#cbd5e1" },
  };
  return valores[estado ?? ""] ?? { etiqueta: estado ?? "—", fondo: "#f8fafc", color: "#475569", borde: "#e2e8f0" };
}

function EstadoPagoBadge({ estado }: { estado?: string | null }) {
  const info = pagoInfo(estado);
  return (
    <span style={{ display: "inline-block", padding: "3px 9px", borderRadius: 999, fontSize: 12, fontWeight: 700, background: info.fondo, color: info.color, border: `1px solid ${info.borde}` }}>
      {info.etiqueta}
    </span>
  );
}

function guardarBlob(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function abrirBlob(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const ventana = window.open(url, "_blank", "noopener,noreferrer");
  if (!ventana) guardarBlob(blob, "comprobante");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export default function PagosPage() {
  const router = useRouter();
  const [rol, setRol] = useState("CLIENTE");
  const [pagos, setPagos] = useState<PagoApi[]>([]);
  const [reservas, setReservas] = useState<ReservaPagoApi[]>([]);
  const [verificaciones, setVerificaciones] = useState<PagoNuevoApi[]>([]);
  const [metodos, setMetodos] = useState<string[]>([METODO_INICIAL]);
  const [saldo, setSaldo] = useState<{ pendingBalance: number; pendingReservations: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [verificandoId, setVerificandoId] = useState<number | null>(null);
  const [descargandoPdf, setDescargandoPdf] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [ultimoPago, setUltimoPago] = useState<number | null>(null);
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [estadoFiltro, setEstadoFiltro] = useState("");
  const [form, setForm] = useState({ reserva: "", metodo: METODO_INICIAL });
  const [observaciones, setObservaciones] = useState<Record<number, string>>({});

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
        setVerificaciones([]);
      } else {
        const bandeja = await PagosService.pendientesVerificacion();
        setVerificaciones(bandeja);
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

  async function verificar(pago: PagoNuevoApi, aprobado: boolean) {
    if (!aprobado && !window.confirm(`¿Rechazar el comprobante del pago #${pago.id}? El cliente podrá subir uno nuevo.`)) return;
    try {
      setVerificandoId(pago.id);
      setError("");
      setMensaje("");
      await PagosService.verificar(pago.id, aprobado, observaciones[pago.id]);
      setObservaciones((actual) => {
        const copia = { ...actual };
        delete copia[pago.id];
        return copia;
      });
      setMensaje(aprobado ? `Pago #${pago.id} aprobado. La reserva quedó aceptada y su detalle está disponible.` : `Pago #${pago.id} rechazado. El cliente podrá subir un nuevo comprobante.`);
      await cargar(rol);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo verificar el pago.");
    } finally {
      setVerificandoId(null);
    }
  }

  async function verComprobante(pagoId: number) {
    try {
      setError("");
      const { blob } = await PagosService.descargarComprobanteArchivo(pagoId);
      abrirBlob(blob);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo abrir el comprobante.");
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
  const tarjeta = { background: "white", border: "1px solid #d8eee0", borderRadius: 10, boxShadow: "0 1px 3px rgba(0,0,0,.06)" };
  const esStaff = rol !== "CLIENTE";

  return (
    <main style={{ minHeight: "100vh", background: "#f8fafc" }}>
      <header style={{ background: "#198754", color: "white", padding: "16px 32px", fontWeight: 700 }}>Sistema de Reservas</header>
      <div style={{ maxWidth: 1180, margin: "0 auto", padding: 32 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "space-between", alignItems: "center" }}>
          <Link href="/portal" style={{ color: "#146c43" }}>← Volver al portal</Link>
          <Link href="/reservas" style={{ background: "#eaf6ee", color: "#14532d", borderRadius: 8, padding: "8px 13px", fontWeight: 700, textDecoration: "none" }}>Ir a reservas</Link>
        </div>
        <h1 style={{ color: "#173525", margin: "20px 0 5px" }}>{esStaff ? "Verificación de pagos" : "Mis pagos"}</h1>
        <p style={{ color: "#64748b", marginTop: 0 }}>
          {esStaff
            ? "Revisa los comprobantes subidos por los clientes y aprueba o rechaza el pago de cada reserva."
            : "Consulta tus pagos y comprobantes. Para pagos por transferencia, sube tu comprobante desde Mis reservas."}
        </p>

        {error && <div role="alert" style={{ background: "#fff1f2", border: "1px solid #fecdd3", color: "#9f1239", padding: "12px 16px", borderRadius: 8, margin: "18px 0" }}>⚠️ {error}</div>}
        {mensaje && <div role="status" style={{ background: "#ecfdf5", border: "1px solid #bbf7d0", color: "#166534", padding: "12px 16px", borderRadius: 8, margin: "18px 0" }}>
          {mensaje}{ultimoPago && <span> <Link href={`/pagos/${ultimoPago}/comprobante`} style={{ textDecoration: "underline", fontWeight: 700 }}>Ver comprobante</Link></span>}
        </div>}

        {esStaff && (
          <section aria-label="Comprobantes pendientes de verificación" style={{ margin: "24px 0" }}>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 12 }}>
              <h2 style={{ color: "#173525", margin: 0, fontSize: 20 }}>Comprobantes por verificar</h2>
              <span style={{ background: verificaciones.length ? "#fff7ed" : "#ecfdf5", color: verificaciones.length ? "#9a3412" : "#166534", border: `1px solid ${verificaciones.length ? "#fed7aa" : "#bbf7d0"}`, borderRadius: 999, padding: "4px 11px", fontSize: 13, fontWeight: 700 }}>
                {verificaciones.length} pendiente{verificaciones.length === 1 ? "" : "s"}
              </span>
            </div>
            {loading ? (
              <div style={{ ...tarjeta, padding: 22, color: "#64748b" }}>Cargando comprobantes…</div>
            ) : verificaciones.length === 0 ? (
              <div style={{ ...tarjeta, padding: 22, color: "#166534", background: "#f0fdf4" }}>No hay comprobantes pendientes de verificación.</div>
            ) : (
              <div style={{ display: "grid", gap: 14 }}>
                {verificaciones.map((pago) => {
                  const reserva = pago.reserva;
                  const procesando = verificandoId === pago.id;
                  return (
                    <article key={pago.id} style={{ ...tarjeta, padding: 18, borderLeft: "5px solid #f59e0b" }}>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "space-between", alignItems: "start" }}>
                        <div>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 9, alignItems: "center" }}>
                            <strong style={{ color: "#14532d", fontSize: 17 }}>{reserva?.codigo ?? `Pago #${pago.id}`}</strong>
                            <EstadoPagoBadge estado={pago.estado} />
                            <span style={{ color: "#64748b", fontSize: 12 }}>Pago #{pago.id}</span>
                          </div>
                          <p style={{ margin: "8px 0 0", color: "#173525", fontWeight: 600 }}>
                            {reserva?.cliente?.nombre ?? "Cliente"} · {reserva?.cancha?.nombre ?? "Cancha"}
                          </p>
                          <p style={{ margin: "4px 0 0", color: "#475569" }}>
                            {fecha(reserva?.fecha)} · {reserva?.horaInicio ?? "—"}–{reserva?.horaFin ?? "—"} · {formatoBs(pago.monto)}
                          </p>
                          <p style={{ margin: "6px 0 0", color: "#64748b", fontSize: 13 }}>
                            {pago.metodo}{pago.referencia ? ` · Ref. ${pago.referencia}` : ""} · Recibido {fechaHora(pago.createdAt)}
                          </p>
                          {reserva?.cliente?.correo && <p style={{ margin: "3px 0 0", color: "#64748b", fontSize: 12 }}>{reserva.cliente.correo}{reserva.cliente.celular ? ` · ${reserva.cliente.celular}` : ""}</p>}
                          {pago.comprobanteDisponible && <p style={{ margin: "3px 0 0", color: "#64748b", fontSize: 12 }}>Comprobante adjunto en el servidor.</p>}
                        </div>
                        <div style={{ minWidth: 250, display: "grid", gap: 8 }}>
                          <button type="button" onClick={() => void verComprobante(pago.id)} style={{ background: "white", color: "#146c43", border: "1px solid #198754", borderRadius: 7, padding: "9px 12px", fontWeight: 700, cursor: "pointer" }}>
                            Ver comprobante
                          </button>
                          <label style={{ color: "#64748b", fontSize: 12 }}>
                            Observación (opcional)
                            <textarea
                              value={observaciones[pago.id] ?? ""}
                              maxLength={500}
                              rows={2}
                              onChange={(event) => setObservaciones((actual) => ({ ...actual, [pago.id]: event.target.value }))}
                              placeholder="Motivo del rechazo o nota de aprobación"
                              style={{ ...inputStyle, resize: "vertical" }}
                            />
                          </label>
                          <div style={{ display: "flex", gap: 8 }}>
                            <button type="button" disabled={procesando} onClick={() => void verificar(pago, true)} style={{ flex: 1, background: procesando ? "#6b9d80" : "#198754", color: "white", border: 0, borderRadius: 7, padding: "9px 12px", fontWeight: 700, cursor: procesando ? "wait" : "pointer" }}>
                              {procesando ? "Procesando…" : "Aprobar"}
                            </button>
                            <button type="button" disabled={procesando} onClick={() => void verificar(pago, false)} style={{ flex: 1, background: "white", color: "#be123c", border: "1px solid #fecdd3", borderRadius: 7, padding: "9px 12px", fontWeight: 700, cursor: procesando ? "wait" : "pointer" }}>
                              Rechazar
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {!esStaff && (
          <>
            <div style={{ background: "#eff6ff", border: "1px solid #bfdbfe", color: "#1e3a8a", padding: "12px 16px", borderRadius: 8, margin: "20px 0", fontSize: 14 }}>
              ¿Hiciste una transferencia? Entra a <Link href="/reservas" style={{ fontWeight: 700, textDecoration: "underline" }}>Mis reservas</Link> y sube la foto o PDF de tu comprobante. El equipo lo revisará y podrás descargar tu detalle cuando sea aceptado.
            </div>

            {saldo && <section aria-label="Saldo pendiente" style={{ display: "flex", flexWrap: "wrap", gap: 24, ...tarjeta, padding: 18, margin: "20px 0" }}>
              <div><span style={{ display: "block", color: "#64748b", fontSize: 13 }}>Saldo pendiente</span><strong style={{ color: "#14532d", fontSize: 21 }}>{formatoBs(saldo.pendingBalance)}</strong></div>
              <div><span style={{ display: "block", color: "#64748b", fontSize: 13 }}>Reservas pendientes de pago</span><strong style={{ color: "#14532d", fontSize: 21 }}>{saldo.pendingReservations}</strong></div>
              {saldo.pendingBalance === 0 && <p role="status" style={{ flexBasis: "100%", color: "#166534", margin: 0 }}>No tienes saldo pendiente.</p>}
            </section>}

            <form onSubmit={registrar} style={{ ...tarjeta, padding: 20, margin: "22px 0", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 14, alignItems: "end" }}>
              <div style={{ gridColumn: "1 / -1" }}>
                <h2 style={{ margin: 0, color: "#173525", fontSize: 18 }}>Pago en línea</h2>
                <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: 13 }}>Usa la pasarela de demostración existente. Para transferencias, sube tu comprobante desde Mis reservas.</p>
              </div>
              <label style={{ color: "#365b47", fontSize: 13 }}>Reserva pendiente
                <select value={form.reserva} onChange={(event) => setForm({ ...form, reserva: event.target.value })} required style={inputStyle}>
                  <option value="">Selecciona…</option>
                  {reservas.map((reserva) => <option key={reserva.id_reserva} value={reserva.id_reserva}>{reserva.codigo ?? `Reserva #${reserva.id_reserva}`} · {formatoBs(montoReserva(reserva))} · {fecha(reserva.fecha ?? reserva.fecha_reserva)}</option>)}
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
              {reservas.length === 0 && <p style={{ gridColumn: "1 / -1", color: "#64748b", margin: 0 }}>No tienes reservas pendientes de pago. Las que tienen comprobante en revisión aparecen en Mis reservas.</p>}
            </form>
          </>
        )}

        <section aria-label="Filtros del historial" style={{ ...tarjeta, padding: 18, margin: "20px 0", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 12, alignItems: "end" }}>
          <label style={{ color: "#365b47", fontSize: 13 }}>Desde<input type="date" value={desde} onChange={(event) => setDesde(event.target.value)} style={inputStyle} /></label>
          <label style={{ color: "#365b47", fontSize: 13 }}>Hasta<input type="date" value={hasta} onChange={(event) => setHasta(event.target.value)} style={inputStyle} /></label>
          <label style={{ color: "#365b47", fontSize: 13 }}>Estado<select value={estadoFiltro} onChange={(event) => setEstadoFiltro(event.target.value)} style={inputStyle}><option value="">Todos</option>{ESTADOS.map((estado) => <option key={estado}>{estado}</option>)}</select></label>
          <button type="button" onClick={() => void filtrar()} style={{ background: "white", color: "#146c43", border: "1px solid #198754", borderRadius: 7, padding: "10px 16px", fontWeight: 700 }}>Filtrar historial</button>
          <button type="button" onClick={() => { setDesde(""); setHasta(""); setEstadoFiltro(""); void cargar(rol); }} style={{ background: "transparent", color: "#64748b", border: "1px solid #cbd5e1", borderRadius: 7, padding: "10px 16px" }}>Limpiar filtros</button>
          <button type="button" onClick={() => void descargarHistorialPdf()} disabled={descargandoPdf || pagos.length === 0} style={{ background: "#146c43", color: "white", border: 0, borderRadius: 7, padding: "10px 16px", fontWeight: 700, cursor: descargandoPdf ? "wait" : "pointer", opacity: pagos.length === 0 ? 0.55 : 1 }}>{descargandoPdf ? "Generando PDF…" : "Descargar historial PDF"}</button>
        </section>

        {loading ? <div style={{ ...tarjeta, padding: 24, color: "#64748b" }}>Cargando pagos…</div> : <div style={{ ...tarjeta, overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr style={{ background: "#eaf6ee", textAlign: "left" }}>{["Pago", "Reserva", "Monto", "Método", "Estado", "Registrado", "Comprobante"].map((item) => <th key={item} style={{ padding: "13px 15px", color: "#14532d" }}>{item}</th>)}</tr></thead>
            <tbody>
              {pagos.map((pago) => (
                <tr key={pago.id_pago} style={{ borderTop: "1px solid #e2e8f0", verticalAlign: "top" }}>
                  <td style={{ padding: "13px 15px" }}>#{pago.id_pago}</td>
                  <td style={{ padding: "13px 15px" }}>#{pago.reserva?.id_reserva ?? "—"}</td>
                  <td style={{ padding: "13px 15px" }}>{formatoBs(Number(pago.monto ?? 0))}</td>
                  <td style={{ padding: "13px 15px" }}>{pago.metodo ?? "—"}</td>
                  <td style={{ padding: "13px 15px" }}><EstadoPagoBadge estado={pago.estado} />{pago.observacion && <div style={{ color: "#9a3412", fontSize: 12, marginTop: 4, maxWidth: 220 }}>{pago.observacion}</div>}</td>
                  <td style={{ padding: "13px 15px" }}>{fechaHora(pago.fechaPago)}</td>
                  <td style={{ padding: "13px 15px" }}>
                    <div style={{ display: "grid", gap: 6 }}>
                      {pago.comprobanteDisponible && <button type="button" onClick={() => void verComprobante(pago.id_pago)} style={{ background: "white", color: "#146c43", border: "1px solid #198754", borderRadius: 7, padding: "5px 9px", cursor: "pointer", fontSize: 12, fontWeight: 700 }}>Ver subido</button>}
                      {pago.estado === "APROBADO" && pago.comprobante && <Link href={`/pagos/${pago.id_pago}/comprobante`} style={{ color: "#146c43", textDecoration: "underline", fontSize: 13 }}>Ver / imprimir</Link>}
                      {!pago.comprobanteDisponible && !(pago.estado === "APROBADO" && pago.comprobante) && <span style={{ color: "#94a3b8" }}>—</span>}
                    </div>
                  </td>
                </tr>
              ))}
              {pagos.length === 0 && <tr><td colSpan={7} style={{ padding: 28, textAlign: "center", color: "#64748b" }}>No hay pagos para mostrar.</td></tr>}
            </tbody>
          </table>
        </div>}
      </div>
    </main>
  );
}
