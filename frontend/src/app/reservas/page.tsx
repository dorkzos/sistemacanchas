"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import {
  CanchaApi,
  CanchasService,
  DisponibilidadReservaApi,
  NuevaReservaApi,
  PagosService,
  ReservasService,
} from "@/services/api";
import { construirOpcionesHorario, etiquetaDuracion } from "./horarios";
import {
  prepararComprobante,
  TAMANO_MAX_COMPROBANTE_MB,
} from "./comprobante";

const ESTADOS_RESERVA = ["PENDIENTE_PAGO", "PENDIENTE", "ACEPTADO", "RECHAZADO", "CANCELADO"];

function fechaHoyBolivia(): string {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/La_Paz",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const valor = (tipo: string) => partes.find((parte) => parte.type === tipo)?.value ?? "";
  return `${valor("year")}-${valor("month")}-${valor("day")}`;
}

function minutosAhoraBolivia(): number {
  const partes = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/La_Paz",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const valor = (tipo: string) => Number(partes.find((parte) => parte.type === tipo)?.value ?? 0);
  return valor("hour") * 60 + valor("minute");
}

function fechaLarga(fecha?: string | null): string {
  if (!fecha) return "—";
  const [anio, mes, dia] = fecha.slice(0, 10).split("-").map(Number);
  if (!anio || !mes || !dia) return fecha;
  return new Date(anio, mes - 1, dia).toLocaleDateString("es-BO", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatoBs(valor: number | string | null | undefined): string {
  return `Bs. ${Number(valor ?? 0).toFixed(2)}`;
}

function estadoInfo(estado?: string | null) {
  const valores: Record<string, { etiqueta: string; fondo: string; color: string; borde: string }> = {
    PENDIENTE_PAGO: { etiqueta: "Pendiente de pago", fondo: "#fff7ed", color: "#9a3412", borde: "#fed7aa" },
    PENDIENTE: { etiqueta: "En verificación", fondo: "#eff6ff", color: "#1d4ed8", borde: "#bfdbfe" },
    ACEPTADO: { etiqueta: "Aceptada", fondo: "#ecfdf5", color: "#166534", borde: "#bbf7d0" },
    CONFIRMADA: { etiqueta: "Aceptada", fondo: "#ecfdf5", color: "#166534", borde: "#bbf7d0" },
    RECHAZADO: { etiqueta: "Pago rechazado", fondo: "#fff1f2", color: "#be123c", borde: "#fecdd3" },
    CANCELADO: { etiqueta: "Cancelada", fondo: "#f1f5f9", color: "#475569", borde: "#cbd5e1" },
  };
  return valores[estado ?? ""] ?? { etiqueta: estado ?? "Sin estado", fondo: "#f8fafc", color: "#475569", borde: "#e2e8f0" };
}

function EstadoBadge({ estado }: { estado?: string | null }) {
  const info = estadoInfo(estado);
  return (
    <span style={{ display: "inline-block", padding: "4px 10px", borderRadius: 999, fontSize: 12, fontWeight: 700, background: info.fondo, color: info.color, border: `1px solid ${info.borde}` }}>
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
  if (!ventana) {
    guardarBlob(blob, "comprobante");
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export default function ReservasPage() {
  const router = useRouter();
  const [rol, setRol] = useState("CLIENTE");
  const [reservas, setReservas] = useState<NuevaReservaApi[]>([]);
  const [canchas, setCanchas] = useState<CanchaApi[]>([]);
  const [disponibilidad, setDisponibilidad] = useState<DisponibilidadReservaApi | null>(null);
  const [loading, setLoading] = useState(true);
  const [cargandoDisponibilidad, setCargandoDisponibilidad] = useState(false);
  const [creando, setCreando] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [cancelandoId, setCancelandoId] = useState<number | null>(null);
  const [descargandoId, setDescargandoId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [reservaComprobante, setReservaComprobante] = useState<NuevaReservaApi | null>(null);
  const [qrPago, setQrPago] = useState("");
  const [archivoComprobante, setArchivoComprobante] = useState<File | null>(null);
  const [referenciaComprobante, setReferenciaComprobante] = useState("");
  const [estadoFiltro, setEstadoFiltro] = useState("");
  const [fechaFiltro, setFechaFiltro] = useState("");
  const [canchaFiltro, setCanchaFiltro] = useState("");
  const [form, setForm] = useState({
    canchaId: "",
    fecha: fechaHoyBolivia(),
    horaInicio: "",
    horaFin: "",
  });
  const [duracionHoras, setDuracionHoras] = useState(1);
  const solicitudDisponibilidad = useRef(0);

  const hoy = fechaHoyBolivia();
  const esCliente = rol === "CLIENTE";
  const canchaSeleccionada = useMemo(
    () => canchas.find((cancha) => cancha.cod_cancha === Number(form.canchaId)) ?? null,
    [canchas, form.canchaId],
  );
  const opcionesHorario = useMemo(
    () => construirOpcionesHorario(disponibilidad, form.fecha, hoy, minutosAhoraBolivia()),
    [disponibilidad, form.fecha, hoy],
  );
  const opcionesDuracion = useMemo(
    () => opcionesHorario.filter((opcion) => opcion.duracionMinutos === duracionHoras * 60),
    [opcionesHorario, duracionHoras],
  );
  const opcionesFin = useMemo(
    () =>
      opcionesDuracion.filter((opcion) => opcion.inicio === form.horaInicio),
    [opcionesDuracion, form.horaInicio],
  );
  const rangoSeleccionado = useMemo(
    () => opcionesFin.find((opcion) => opcion.fin === form.horaFin) ?? null,
    [opcionesFin, form.horaFin],
  );
  const duracion = rangoSeleccionado?.duracionMinutos ?? 0;
  const precioHora = Number(disponibilidad?.cancha?.precioHora ?? canchaSeleccionada?.precio_hora ?? 0);
  const totalEstimado = Number(((precioHora * duracion) / 60).toFixed(2));

  useEffect(() => {
    if (!reservaComprobante) {
      setQrPago("");
      return;
    }

    let vigente = true;
    const datosPago = JSON.stringify({
      tipo: "reserva-cancha",
      codigo: reservaComprobante.codigo,
      monto: Number(reservaComprobante.total).toFixed(2),
      vence: reservaComprobante.fechaLimitePago ?? null,
    });

    void QRCode.toDataURL(datosPago, {
      errorCorrectionLevel: "M",
      margin: 2,
      width: 220,
    }).then((url) => {
      if (vigente) setQrPago(url);
    }).catch(() => {
      if (vigente) setQrPago("");
    });

    return () => {
      vigente = false;
    };
  }, [reservaComprobante]);

  async function cargarReservas(actualRol: string, filtros?: { estado?: string; fecha?: string; canchaId?: string }) {
    if (actualRol === "CLIENTE") {
      setReservas(await ReservasService.misReservas());
      return;
    }
    const idCancha = filtros?.canchaId ?? canchaFiltro;
    setReservas(
      await ReservasService.listarStaff({
        estado: filtros ? filtros.estado : estadoFiltro,
        fecha: filtros ? filtros.fecha : fechaFiltro,
        canchaId: idCancha ? Number(idCancha) : undefined,
      }),
    );
  }

  useEffect(() => {
    const token = window.localStorage.getItem("access_token") ?? window.localStorage.getItem("token");
    const raw = window.localStorage.getItem("usuario");
    if (!token || !raw) {
      router.replace("/login");
      return;
    }
    let actualRol = "CLIENTE";
    try {
      actualRol = (JSON.parse(raw) as { rol?: string }).rol ?? "CLIENTE";
    } catch {
      window.localStorage.removeItem("usuario");
      window.localStorage.removeItem("access_token");
      router.replace("/login");
      return;
    }
    setRol(actualRol);
    void (async () => {
      try {
        setLoading(true);
        setError("");
        const [listaCanchas, listaReservas] = await Promise.all([
          actualRol === "CLIENTE"
            ? CanchasService.getDisponibles<CanchaApi>()
            : CanchasService.getAll<CanchaApi>(),
          actualRol === "CLIENTE"
            ? ReservasService.misReservas()
            : ReservasService.listarStaff(),
        ]);
        setCanchas(listaCanchas);
        setReservas(listaReservas);
        if (actualRol === "CLIENTE" && listaCanchas.length > 0) {
          setForm((actual) => ({ ...actual, canchaId: actual.canchaId || String(listaCanchas[0].cod_cancha) }));
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "No se pudieron cargar las reservas.");
      } finally {
        setLoading(false);
      }
    })();
  }, [router]);

  useEffect(() => {
    if (!form.canchaId || !form.fecha) {
      setDisponibilidad(null);
      return;
    }
    const solicitud = ++solicitudDisponibilidad.current;
    setCargandoDisponibilidad(true);
    setError("");
    void ReservasService.disponibilidad(Number(form.canchaId), form.fecha)
      .then((data) => {
        if (solicitud !== solicitudDisponibilidad.current) return;
        setDisponibilidad(data);
      })
      .catch((err: unknown) => {
        if (solicitud !== solicitudDisponibilidad.current) return;
        setDisponibilidad(null);
        setForm((actual) => ({ ...actual, horaInicio: "", horaFin: "" }));
        setError(err instanceof Error ? err.message : "No se pudo consultar la disponibilidad.");
      })
      .finally(() => {
        if (solicitud === solicitudDisponibilidad.current) setCargandoDisponibilidad(false);
      });
  }, [form.canchaId, form.fecha, hoy]);

  useEffect(() => {
    const actual = opcionesDuracion.find(
      (opcion) => opcion.inicio === form.horaInicio && opcion.fin === form.horaFin,
    );
    if (actual) return;
    const primero = opcionesDuracion[0];
    const siguienteHoraInicio = primero?.inicio ?? "";
    const siguienteHoraFin = primero?.fin ?? "";
    if (form.horaInicio === siguienteHoraInicio && form.horaFin === siguienteHoraFin) {
      return;
    }
    setForm((actualForm) => ({
      ...actualForm,
      horaInicio: siguienteHoraInicio,
      horaFin: siguienteHoraFin,
    }));
  }, [opcionesDuracion, form.horaInicio, form.horaFin]);

  async function crearReserva(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.canchaId || !form.fecha || !form.horaInicio || !form.horaFin) {
      setError("Selecciona cancha, fecha y un horario disponible.");
      return;
    }
    if (!rangoSeleccionado) {
      setError("Selecciona un horario disponible dentro de la atención de la cancha, con una duración máxima de 4 horas.");
      return;
    }
    try {
      setCreando(true);
      setError("");
      setMensaje("");
      const creada = await ReservasService.crearNueva({
        canchaId: Number(form.canchaId),
        fecha: form.fecha,
        horaInicio: form.horaInicio,
        horaFin: form.horaFin,
      });
      setMensaje(`Reserva ${creada.codigo} creada. Sube tu comprobante para iniciar la verificación.`);
      setReservaComprobante(creada);
      setArchivoComprobante(null);
      setReferenciaComprobante("");
      await cargarReservas(rol);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo crear la reserva.");
    } finally {
      setCreando(false);
    }
  }

  async function subirComprobante(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reservaComprobante || !archivoComprobante) {
      setError("Selecciona el archivo de tu comprobante.");
      return;
    }
    try {
      setSubiendo(true);
      setError("");
      setMensaje("");
      const archivo = await prepararComprobante(archivoComprobante);
      await ReservasService.subirComprobante(
        reservaComprobante.id,
        archivo,
        referenciaComprobante,
      );
      setMensaje("Comprobante recibido. La reserva quedó en verificación y el equipo revisará el pago.");
      setReservaComprobante(null);
      setArchivoComprobante(null);
      setReferenciaComprobante("");
      await cargarReservas(rol);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo subir el comprobante.");
    } finally {
      setSubiendo(false);
    }
  }

  async function cancelar(reserva: NuevaReservaApi) {
    if (!window.confirm(`¿Cancelar la reserva ${reserva.codigo}? Esta acción no se puede deshacer.`)) return;
    try {
      setCancelandoId(reserva.id);
      setError("");
      setMensaje("");
      await ReservasService.cancelarNueva(reserva.id);
      setMensaje(`La reserva ${reserva.codigo} fue cancelada.`);
      await cargarReservas(rol);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo cancelar la reserva.");
    } finally {
      setCancelandoId(null);
    }
  }

  async function descargarDetalle(reserva: NuevaReservaApi) {
    try {
      setDescargandoId(reserva.id);
      setError("");
      const { blob, nombre } = await ReservasService.descargarDetallePdf(reserva.id);
      guardarBlob(blob, nombre ?? `detalle-reserva-${reserva.codigo}.pdf`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo descargar el detalle.");
    } finally {
      setDescargandoId(null);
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

  async function aplicarFiltros(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      setLoading(true);
      setError("");
      await cargarReservas(rol, { estado: estadoFiltro, fecha: fechaFiltro, canchaId: canchaFiltro });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudieron filtrar las reservas.");
    } finally {
      setLoading(false);
    }
  }

  const inputStyle = {
    display: "block",
    width: "100%",
    padding: "9px 10px",
    marginTop: 5,
    border: "1px solid #b7d7c4",
    borderRadius: 8,
    background: "white",
    color: "#173525",
  };
  const tarjeta = {
    background: "white",
    border: "1px solid #d8eee0",
    borderRadius: 12,
    boxShadow: "0 1px 3px rgba(0,0,0,.05)",
  };

  return (
    <main style={{ minHeight: "100vh", background: "#f8fafc" }}>
      <header style={{ background: "#0f5132", color: "white", padding: "16px 32px", fontWeight: 700 }}>
        Sistema de Reservas
      </header>
      <div style={{ maxWidth: 1180, margin: "0 auto", padding: 32 }}>
        <Link href="/portal" style={{ color: "#146c43" }}>← Volver al portal</Link>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 16, justifyContent: "space-between", alignItems: "end", marginTop: 20 }}>
          <div>
            <h1 style={{ color: "#173525", margin: 0 }}>{esCliente ? "Reserva tu cancha" : "Reservas del sistema"}</h1>
            <p style={{ color: "#64748b", margin: "6px 0 0" }}>
              {esCliente
                ? "Elige una cancha y un horario libre. Después sube el comprobante de tu pago."
                : "Consulta reservas, estados de pago y descarga los detalles aceptados."}
            </p>
          </div>
          {!esCliente && (
            <Link href="/pagos" style={{ background: "#146c43", color: "white", borderRadius: 8, padding: "10px 16px", fontWeight: 700, textDecoration: "none" }}>
              Bandeja de verificación de pagos
            </Link>
          )}
        </div>

        {error && <div role="alert" style={{ background: "#fff1f2", border: "1px solid #fecdd3", color: "#9f1239", padding: "12px 16px", borderRadius: 8, margin: "18px 0" }}>⚠️ {error}</div>}
        {mensaje && <div role="status" style={{ background: "#ecfdf5", border: "1px solid #bbf7d0", color: "#166534", padding: "12px 16px", borderRadius: 8, margin: "18px 0" }}>✓ {mensaje}</div>}

        {esCliente && reservaComprobante && (
          <form onSubmit={subirComprobante} style={{ ...tarjeta, padding: 20, margin: "20px 0", borderColor: "#fed7aa", background: "#fffbf5" }}>
            <h2 style={{ margin: "0 0 6px", color: "#9a3412", fontSize: 18 }}>Subir comprobante de pago</h2>
            <p style={{ margin: "0 0 14px", color: "#7c2d12", fontSize: 14 }}>
              Reserva <strong>{reservaComprobante.codigo}</strong> · {formatoBs(reservaComprobante.total)}. Formatos permitidos: JPG, PNG, WebP o PDF (máximo {TAMANO_MAX_COMPROBANTE_MB} MB; las imágenes grandes se optimizan automáticamente).
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 18, alignItems: "center", marginBottom: 16, padding: 14, border: "1px solid #fed7aa", borderRadius: 10, background: "#fff7ed" }}>
              <div style={{ minWidth: 220 }}>
                <strong style={{ display: "block", color: "#9a3412", marginBottom: 5 }}>Código de pago</strong>
                <span style={{ display: "block", color: "#7c2d12", fontSize: 13 }}>{reservaComprobante.codigo}</span>
                <span style={{ display: "block", color: "#7c2d12", fontSize: 13 }}>Monto: {formatoBs(reservaComprobante.total)}</span>
                <span style={{ display: "block", color: "#7c2d12", fontSize: 13 }}>
                  Vence: {reservaComprobante.fechaLimitePago
                    ? new Date(reservaComprobante.fechaLimitePago).toLocaleString("es-BO", { dateStyle: "short", timeStyle: "short" })
                    : "sin fecha"}
                </span>
                <p style={{ margin: "8px 0 0", color: "#9a3412", fontSize: 12 }}>
                  Este QR contiene los datos de la reserva para identificar el pago. No realiza una transferencia bancaria automáticamente.
                </p>
              </div>
              {qrPago ? (
                <Image src={qrPago} alt={`Datos de pago de la reserva ${reservaComprobante.codigo}`} width={220} height={220} unoptimized style={{ background: "white", padding: 8, borderRadius: 8 }} />
              ) : (
                <span style={{ color: "#9a3412", fontSize: 13 }}>Generando QR…</span>
              )}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 14, alignItems: "end" }}>
              <label style={{ color: "#365b47", fontSize: 13 }}>
                Archivo del comprobante
                <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required onChange={(event) => setArchivoComprobante(event.target.files?.[0] ?? null)} style={inputStyle} />
              </label>
              <label style={{ color: "#365b47", fontSize: 13 }}>
                Referencia o número de operación (opcional)
                <input value={referenciaComprobante} maxLength={150} onChange={(event) => setReferenciaComprobante(event.target.value)} placeholder="Ej. 123456789" style={inputStyle} />
              </label>
              <button type="submit" disabled={subiendo || !archivoComprobante} style={{ background: subiendo ? "#6b9d80" : "#198754", color: "white", border: 0, borderRadius: 8, padding: "11px 16px", fontWeight: 700, cursor: subiendo ? "wait" : "pointer" }}>
                {subiendo ? "Enviando…" : "Enviar comprobante"}
              </button>
              <button type="button" onClick={() => { setReservaComprobante(null); setArchivoComprobante(null); }} style={{ background: "transparent", color: "#64748b", border: "1px solid #cbd5e1", borderRadius: 8, padding: "11px 16px" }}>
                Ahora no
              </button>
            </div>
          </form>
        )}

        {esCliente && (
          <section aria-label="Nueva reserva" style={{ ...tarjeta, padding: 22, margin: "22px 0" }}>
            <h2 style={{ margin: "0 0 16px", color: "#173525", fontSize: 19 }}>Nueva reserva</h2>
            {canchas.length === 0 && !loading && <p style={{ color: "#9a3412", margin: 0 }}>No hay canchas habilitadas para reservar en este momento.</p>}
            <form onSubmit={crearReserva} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 14, alignItems: "end" }}>
              <label style={{ color: "#365b47", fontSize: 13 }}>
                Cancha
                <select value={form.canchaId} onChange={(event) => setForm({ ...form, canchaId: event.target.value })} required style={inputStyle}>
                  <option value="">Selecciona…</option>
                  {canchas.map((cancha) => (
                    <option key={cancha.cod_cancha} value={cancha.cod_cancha}>
                      {cancha.nombre || `Cancha #${cancha.cod_cancha}`} · {formatoBs(cancha.precio_hora)}/h
                    </option>
                  ))}
                </select>
              </label>
              <label style={{ color: "#365b47", fontSize: 13 }}>
                Fecha
                <input type="date" min={hoy} value={form.fecha} onChange={(event) => setForm({ ...form, fecha: event.target.value })} required style={inputStyle} />
              </label>
              <label style={{ color: "#365b47", fontSize: 13 }}>
                Horario
                <select
                  value={form.horaInicio && form.horaFin ? `${form.horaInicio}-${form.horaFin}` : ""}
                  onChange={(event) => {
                    const opcion = opcionesDuracion.find(
                      (actual) => `${actual.inicio}-${actual.fin}` === event.target.value,
                    );
                    setForm((actual) => ({
                      ...actual,
                      horaInicio: opcion?.inicio ?? "",
                      horaFin: opcion?.fin ?? "",
                    }));
                  }}
                  required
                  disabled={cargandoDisponibilidad || opcionesDuracion.length === 0}
                  style={inputStyle}
                >
                  <option value="">
                    {cargandoDisponibilidad ? "Cargando…" : opcionesDuracion.length === 0 ? "Sin horarios" : "Selecciona…"}
                  </option>
                  {opcionesDuracion.map((opcion) => (
                    <option key={`${opcion.inicio}-${opcion.fin}`} value={`${opcion.inicio}-${opcion.fin}`}>
                      {opcion.inicio}–{opcion.fin}
                    </option>
                  ))}
                </select>
              </label>
              <label style={{ color: "#365b47", fontSize: 13 }}>
                Duración
                <select
                  value={duracionHoras}
                  onChange={(event) => {
                    const nuevaDuracion = Number(event.target.value);
                    const primeraOpcion = opcionesHorario.find(
                      (opcion) => opcion.duracionMinutos === nuevaDuracion * 60,
                    );
                    setDuracionHoras(nuevaDuracion);
                    setForm((actual) => ({
                      ...actual,
                      horaInicio: primeraOpcion?.inicio ?? "",
                      horaFin: primeraOpcion?.fin ?? "",
                    }));
                  }}
                  required
                  disabled={cargandoDisponibilidad || opcionesHorario.length === 0}
                  style={inputStyle}
                >
                  {[1, 2, 3, 4].map((horas) => (
                    <option key={horas} value={horas}>
                      {etiquetaDuracion(horas * 60)}
                    </option>
                  ))}
                </select>
              </label>
              <div style={{ color: "#365b47", fontSize: 13 }}>
                <span style={{ display: "block", color: "#64748b" }}>Hora de fin</span>
                <strong style={{ fontSize: 18 }}>{form.horaFin || "—"}</strong>
              </div>
              <div style={{ color: "#365b47", fontSize: 13 }}>
                <span style={{ display: "block", color: "#64748b" }}>Total estimado</span>
                <strong style={{ fontSize: 18, color: "#14532d" }}>{formatoBs(totalEstimado)}</strong>
              </div>
              <button type="submit" disabled={creando || cargandoDisponibilidad || !rangoSeleccionado} style={{ background: creando ? "#6b9d80" : "#198754", color: "white", border: 0, borderRadius: 8, padding: "11px 18px", fontWeight: 700, cursor: creando ? "wait" : "pointer", opacity: !rangoSeleccionado ? 0.6 : 1 }}>
                {creando ? "Creando…" : "Reservar"}
              </button>
            </form>
            <p style={{ margin: "10px 0 0", color: "#64748b", fontSize: 12 }}>
              Los horarios se calculan según la atención configurada para cada cancha · Duración: de 1 a 4 horas.
            </p>

            <div style={{ marginTop: 18, borderTop: "1px solid #e2e8f0", paddingTop: 16 }}>
              {cargandoDisponibilidad && <p style={{ color: "#64748b", margin: 0 }}>Consultando horarios disponibles…</p>}
              {!cargandoDisponibilidad && disponibilidad && (
                <>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                    <span style={{ fontSize: 13, color: "#475569" }}>{disponibilidad.nombreDia} · {fechaLarga(disponibilidad.fecha)}</span>
                    {disponibilidad.horarios.map((horario) => (
                      <span key={horario.id} style={{ fontSize: 12, background: "#eaf6ee", color: "#14532d", borderRadius: 999, padding: "3px 9px" }}>{horario.horaInicio}–{horario.horaFin}</span>
                    ))}
                  </div>
                  {disponibilidad.horarios.length === 0 ? (
                    <p style={{ color: "#9a3412", margin: 0 }}>Esta cancha todavía no tiene horarios de atención configurados. Contacta al administrador.</p>
                  ) : opcionesDuracion.length === 0 ? (
                    <p style={{ color: "#9a3412", margin: 0 }}>No hay horarios disponibles dentro de la atención configurada para esta fecha. Puedes elegir otro día u otra cancha.</p>
                  ) : (
                    <div>
                      <p style={{ margin: "0 0 8px", color: "#475569", fontSize: 13 }}>
                        Horarios disponibles para {etiquetaDuracion(duracionHoras * 60)}:
                      </p>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                        {opcionesDuracion.map((slot) => {
                          const activo = form.horaInicio === slot.inicio && form.horaFin === slot.fin;
                          return (
                            <button
                              key={`${slot.inicio}-${slot.fin}`}
                              type="button"
                              onClick={() => setForm((actual) => ({ ...actual, horaInicio: slot.inicio, horaFin: slot.fin }))}
                              style={{ background: activo ? "#198754" : "#f8fafc", color: activo ? "white" : "#14532d", border: "1px solid #b7d7c4", borderRadius: 7, padding: "7px 11px", cursor: "pointer", fontWeight: 600 }}
                            >
                              {slot.inicio}–{slot.fin}
                            </button>
                          );
                          })}
                      </div>
                    </div>
                  )}
                  {disponibilidad.reservasOcupadas.length > 0 && (
                    <p style={{ margin: "12px 0 0", color: "#64748b", fontSize: 12 }}>
                      Ocupadas: {disponibilidad.reservasOcupadas.map((item) => `${item.horaInicio}–${item.horaFin}`).join(", ")}
                    </p>
                  )}
                </>
              )}
              {!cargandoDisponibilidad && !disponibilidad && form.canchaId && <p style={{ color: "#64748b", margin: 0 }}>Selecciona una fecha para consultar la disponibilidad.</p>}
            </div>
          </section>
        )}

        {!esCliente && (
          <form onSubmit={aplicarFiltros} style={{ ...tarjeta, padding: 18, margin: "20px 0", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12, alignItems: "end" }}>
            <label style={{ color: "#365b47", fontSize: 13 }}>
              Estado
              <select value={estadoFiltro} onChange={(event) => setEstadoFiltro(event.target.value)} style={inputStyle}>
                <option value="">Todos</option>
                {ESTADOS_RESERVA.map((estado) => <option key={estado} value={estado}>{estadoInfo(estado).etiqueta}</option>)}
              </select>
            </label>
            <label style={{ color: "#365b47", fontSize: 13 }}>
              Fecha
              <input type="date" value={fechaFiltro} onChange={(event) => setFechaFiltro(event.target.value)} style={inputStyle} />
            </label>
            <label style={{ color: "#365b47", fontSize: 13 }}>
              Cancha
              <select value={canchaFiltro} onChange={(event) => setCanchaFiltro(event.target.value)} style={inputStyle}>
                <option value="">Todas</option>
                {canchas.map((cancha) => <option key={cancha.cod_cancha} value={cancha.cod_cancha}>{cancha.nombre || `Cancha #${cancha.cod_cancha}`}</option>)}
              </select>
            </label>
            <button type="submit" style={{ background: "#198754", color: "white", border: 0, borderRadius: 8, padding: "11px 16px", fontWeight: 700 }}>Filtrar</button>
            <button type="button" onClick={() => { setEstadoFiltro(""); setFechaFiltro(""); setCanchaFiltro(""); void (async () => { setLoading(true); await cargarReservas(rol, { estado: "", fecha: "", canchaId: "" }); setLoading(false); })(); }} style={{ background: "transparent", color: "#64748b", border: "1px solid #cbd5e1", borderRadius: 8, padding: "11px 16px" }}>Limpiar</button>
          </form>
        )}

        <section aria-label="Listado de reservas" style={{ marginTop: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h2 style={{ margin: 0, color: "#173525", fontSize: 20 }}>{esCliente ? "Mis reservas" : "Reservas registradas"}</h2>
            <span style={{ color: "#64748b", fontSize: 13 }}>{reservas.length} {reservas.length === 1 ? "reserva" : "reservas"}</span>
          </div>

          {loading ? (
            <div style={{ ...tarjeta, padding: 24, color: "#64748b" }}>Cargando reservas…</div>
          ) : reservas.length === 0 ? (
            <div style={{ ...tarjeta, padding: 24, color: "#64748b" }}>No hay reservas para mostrar.</div>
          ) : (
            <div style={{ display: "grid", gap: 14 }}>
              {reservas.map((reserva) => {
                const estado = estadoInfo(reserva.estado);
                const pago = reserva.pagoActual;
                const puedeSubir = ["PENDIENTE_PAGO", "RECHAZADO"].includes(reserva.estado);
                const puedeCancelar = ["PENDIENTE_PAGO", "PENDIENTE", "RECHAZADO"].includes(reserva.estado);
                return (
                  <article key={reserva.id} style={{ ...tarjeta, padding: 18, borderLeft: `5px solid ${estado.color}` }}>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "space-between", alignItems: "start" }}>
                      <div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
                          <strong style={{ color: "#14532d", fontSize: 17 }}>{reserva.codigo}</strong>
                          <EstadoBadge estado={reserva.estado} />
                          {reserva.detalle && <span style={{ fontSize: 12, color: "#64748b" }}>Constancia {reserva.detalle.codigo}</span>}
                        </div>
                        <p style={{ margin: "8px 0 0", color: "#173525", fontWeight: 600 }}>
                          {reserva.cancha?.nombre ?? "Cancha"} · {fechaLarga(reserva.fecha)}
                        </p>
                        <p style={{ margin: "4px 0 0", color: "#475569" }}>
                          {reserva.horaInicio}–{reserva.horaFin} · {reserva.duracionMinutos} min · {formatoBs(reserva.total)}
                          {!esCliente && reserva.cliente?.nombre ? ` · ${reserva.cliente.nombre}` : ""}
                        </p>
                        {pago && (
                          <p style={{ margin: "6px 0 0", color: "#64748b", fontSize: 13 }}>
                            Pago #{pago.id} · {pago.metodo} · {pago.estado}
                            {pago.referencia ? ` · Ref. ${pago.referencia}` : ""}
                          </p>
                        )}
                        {pago?.observacion && <p style={{ margin: "6px 0 0", color: "#9a3412", fontSize: 13 }}>Observación: {pago.observacion}</p>}
                        {pago?.verificadoPor?.nombre && <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: 12 }}>Verificado por {pago.verificadoPor.nombre}</p>}
                        {reserva.estado === "PENDIENTE_PAGO" && reserva.fechaLimitePago && (
                          <p style={{ margin: "6px 0 0", color: "#9a3412", fontSize: 13 }}>
                            Sube tu comprobante antes de {new Date(reserva.fechaLimitePago).toLocaleTimeString("es-BO", { hour: "2-digit", minute: "2-digit" })}.
                          </p>
                        )}
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "flex-end" }}>
                        {pago?.comprobanteUrl && (
                          <button type="button" onClick={() => void verComprobante(pago.id)} style={{ background: "white", color: "#146c43", border: "1px solid #198754", borderRadius: 7, padding: "8px 12px", fontWeight: 700, cursor: "pointer" }}>
                            Ver comprobante
                          </button>
                        )}
                        {esCliente && puedeSubir && (
                          <button type="button" onClick={() => { setReservaComprobante(reserva); setArchivoComprobante(null); setReferenciaComprobante(""); }} style={{ background: "#198754", color: "white", border: 0, borderRadius: 7, padding: "8px 12px", fontWeight: 700, cursor: "pointer" }}>
                            Subir comprobante
                          </button>
                        )}
                        {["ACEPTADO", "CONFIRMADA"].includes(reserva.estado) && (
                          <button type="button" onClick={() => void descargarDetalle(reserva)} disabled={descargandoId === reserva.id} style={{ background: "#146c43", color: "white", border: 0, borderRadius: 7, padding: "8px 12px", fontWeight: 700, cursor: "pointer" }}>
                            {descargandoId === reserva.id ? "Generando…" : "Descargar detalle PDF"}
                          </button>
                        )}
                        {esCliente && puedeCancelar && (
                          <button type="button" onClick={() => void cancelar(reserva)} disabled={cancelandoId === reserva.id} style={{ background: "white", color: "#be123c", border: "1px solid #fecdd3", borderRadius: 7, padding: "8px 12px", fontWeight: 700, cursor: "pointer" }}>
                            {cancelandoId === reserva.id ? "Cancelando…" : "Cancelar"}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
