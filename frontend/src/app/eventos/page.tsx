"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CanchaApi, CanchasService, EventosService } from "@/services/api";

type EventoCancha = { codCancha?: number; cod_cancha?: number; nombreCancha?: string; nombre?: string };
type Evento = {
  id_evento: number;
  nombre?: string;
  descripcion?: string | null;
  tipoEvento?: string;
  fechaInicio?: string;
  fechaFin?: string;
  horaInicio?: string;
  horaFin?: string;
  estado?: string;
  administrador?: { nombres?: string; correo?: string };
  canchas?: EventoCancha[];
};
type Resumen = {
  totalEventos: number;
  porEstado: Array<{ estado: string; total: number }>;
  porTipo: Array<{ tipo: string; total: number }>;
  porCancha: Array<{ cancha: string; eventos: number }>;
};
type Formulario = {
  id?: number;
  nombre: string;
  tipo_evento: string;
  descripcion: string;
  fecha_inicio: string;
  fecha_fin: string;
  hora_inicio: string;
  hora_fin: string;
  estado: string;
  cod_canchas: number[];
};

const ESTADOS = ["PROGRAMADO", "EN_CURSO", "FINALIZADO", "CANCELADO"];
const TRANSICIONES: Record<string, string[]> = {
  PROGRAMADO: ["EN_CURSO", "CANCELADO"],
  EN_CURSO: ["FINALIZADO", "CANCELADO"],
  FINALIZADO: [],
  CANCELADO: [],
};
const TIPOS_SUGERIDOS = ["Torneo", "Amistoso", "Entrenamiento", "Evento social", "Clínica"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

const formularioVacio: Formulario = {
  nombre: "",
  tipo_evento: "Torneo",
  descripcion: "",
  fecha_inicio: "",
  fecha_fin: "",
  hora_inicio: "08:00",
  hora_fin: "18:00",
  estado: "PROGRAMADO",
  cod_canchas: [],
};

function hoyISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function rangoResumenPorDefecto() {
  const hoy = new Date();
  const desde = new Date(hoy);
  desde.setDate(desde.getDate() - 30);
  const hasta = new Date(hoy);
  hasta.setDate(hasta.getDate() + 120);
  return { desde: desde.toISOString().slice(0, 10), hasta: hasta.toISOString().slice(0, 10) };
}

function fechaCancha(cancha: EventoCancha): number {
  return Number(cancha.codCancha ?? cancha.cod_cancha ?? 0);
}

function nombreCancha(cancha: EventoCancha): string {
  return cancha.nombreCancha ?? cancha.nombre ?? `Cancha ${fechaCancha(cancha)}`;
}

/** Duración en horas de un evento, a partir de sus horas "HH:mm[:ss]". */
function horasDe(evento: Evento): number {
  const inicio = (evento.horaInicio ?? "").slice(0, 5);
  const fin = (evento.horaFin ?? "").slice(0, 5);
  if (!inicio || !fin) return 0;
  const [hi, mi] = inicio.split(":").map(Number);
  const [hf, mf] = fin.split(":").map(Number);
  const minutos = hf * 60 + mf - (hi * 60 + mi);
  return minutos > 0 ? minutos / 60 : 0;
}

/** "2026-10" -> "oct 26" sin depender del locale (evita diferencias de hidratación). */
function etiquetaMes(mes: string): string {
  const numero = Number(mes.slice(5, 7));
  return `${MESES[numero - 1] ?? ""} ${mes.slice(2, 4)}`;
}

function colorEstado(estado: string): { background: string; color: string } {
  const colores: Record<string, { background: string; color: string }> = {
    PROGRAMADO: { background: "#e0f2fe", color: "#075985" },
    EN_CURSO: { background: "#fef9c3", color: "#854d0e" },
    FINALIZADO: { background: "#dcfce7", color: "#166534" },
    CANCELADO: { background: "#fee2e2", color: "#991b1b" },
  };
  return colores[estado] ?? { background: "#e2e8f0", color: "#334155" };
}

/** Color sólido del gráfico donut por estado. */
const COLOR_GRAFICO_ESTADO: Record<string, string> = {
  PROGRAMADO: "#38bdf8",
  EN_CURSO: "#facc15",
  FINALIZADO: "#4ade80",
  CANCELADO: "#f87171",
};

const inputStyle = { display: "block", width: "100%", padding: 9, marginTop: 5, border: "1px solid #b7d7c4", borderRadius: 7, boxSizing: "border-box" as const };
const labelStyle = { color: "#365b47", fontSize: 13 };
const cardStyle = { background: "white", border: "1px solid #d8eee0", borderRadius: 10, padding: 20, margin: "22px 0" };
const buttonStyle = { background: "#198754", color: "white", border: 0, borderRadius: 7, padding: "10px 16px", fontWeight: 700, cursor: "pointer" };
const buttonSecundario = { background: "white", color: "#146c43", border: "1px solid #198754", borderRadius: 7, padding: "10px 16px", fontWeight: 700, cursor: "pointer" };
const thStyle = { padding: "13px 15px", color: "#14532d", textAlign: "left" as const, whiteSpace: "nowrap" as const };
const tdStyle = { padding: "13px 15px" };
const tarjetaGrafico = { border: "1px solid #e2e8f0", borderRadius: 8, padding: 14, background: "white" };
const tituloGrafico = { margin: "0 0 12px", fontSize: 14, color: "#14532d" };
const textoSinDatos = { color: "#64748b", fontSize: 13, margin: 0 };

export default function EventosPage() {
  const router = useRouter();
  const formRef = useRef<HTMLElement>(null);
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [canchas, setCanchas] = useState<CanchaApi[]>([]);
  const [rol, setRol] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [form, setForm] = useState<Formulario>(formularioVacio);
  const [detalle, setDetalle] = useState<Evento | null>(null);
  const [filtroEstado, setFiltroEstado] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("");
  const [filtroDesde, setFiltroDesde] = useState("");
  const [filtroHasta, setFiltroHasta] = useState("");
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [rangoResumen, setRangoResumen] = useState(rangoResumenPorDefecto);
  const [cargandoResumen, setCargandoResumen] = useState(false);

  async function cargar() {
    try {
      setLoading(true);
      setError("");
      const [lista, listaCanchas] = await Promise.all([
        EventosService.listar<Evento>(),
        CanchasService.getAll<CanchaApi>(),
      ]);
      setEventos(lista);
      setCanchas(listaCanchas);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los eventos.");
    } finally {
      setLoading(false);
    }
  }

  async function cargarResumen() {
    try {
      setCargandoResumen(true);
      setResumen(await EventosService.resumen<Resumen>(rangoResumen.desde, rangoResumen.hasta));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo cargar el resumen de eventos.");
    } finally {
      setCargandoResumen(false);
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
      const rolUsuario = usuario.rol ?? "";
      if (!["ADMINISTRADOR", "EMPLEADO", "CLIENTE"].includes(rolUsuario)) {
        router.replace("/portal");
        return;
      }
      setRol(rolUsuario);
      cargar();
      cargarResumen();
    } catch {
      window.localStorage.removeItem("usuario");
      window.localStorage.removeItem("access_token");
      router.replace("/login");
    }
    // La carga inicial se ejecuta una sola vez al montar el componente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  // El formulario vive arriba: al desplegarlo lo acercamos a la vista.
  useEffect(() => {
    if (mostrarFormulario) {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [mostrarFormulario]);

  function limpiarFormulario() {
    setForm(formularioVacio);
  }

  function abrirCrear() {
    setForm(formularioVacio);
    setError("");
    setMensaje("");
    setMostrarFormulario(true);
  }

  function iniciarEdicion(evento: Evento) {
    setForm({
      id: evento.id_evento,
      nombre: evento.nombre ?? "",
      tipo_evento: evento.tipoEvento ?? "",
      descripcion: evento.descripcion ?? "",
      fecha_inicio: (evento.fechaInicio ?? "").slice(0, 10),
      fecha_fin: (evento.fechaFin ?? "").slice(0, 10),
      hora_inicio: (evento.horaInicio ?? "").slice(0, 5) || "08:00",
      hora_fin: (evento.horaFin ?? "").slice(0, 5) || "18:00",
      estado: evento.estado ?? "PROGRAMADO",
      cod_canchas: (evento.canchas ?? []).map(fechaCancha).filter(Boolean),
    });
    setError("");
    setMensaje("");
    setMostrarFormulario(true);
  }

  function alternarCancha(codCancha: number) {
    setForm((actual) => ({
      ...actual,
      cod_canchas: actual.cod_canchas.includes(codCancha)
        ? actual.cod_canchas.filter((codigo) => codigo !== codCancha)
        : [...actual.cod_canchas, codCancha],
    }));
  }

  async function guardar(event: FormEvent) {
    event.preventDefault();
    if (!form.cod_canchas.length) {
      setError("Selecciona al menos una cancha para el evento.");
      return;
    }
    const payload = {
      nombre: form.nombre,
      tipo_evento: form.tipo_evento,
      descripcion: form.descripcion || undefined,
      fecha_inicio: form.fecha_inicio,
      fecha_fin: form.fecha_fin,
      hora_inicio: form.hora_inicio,
      hora_fin: form.hora_fin,
      estado: form.estado,
      cod_canchas: form.cod_canchas,
    };
    try {
      setGuardando(true);
      setError("");
      setMensaje("");
      if (form.id) {
        await EventosService.actualizar(form.id, payload);
        setMensaje("Evento actualizado correctamente.");
      } else {
        await EventosService.crear(payload);
        setMensaje("Evento creado correctamente.");
      }
      limpiarFormulario();
      setMostrarFormulario(false);
      await Promise.all([cargar(), cargarResumen()]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el evento.");
    } finally {
      setGuardando(false);
    }
  }

  async function cambiarEstado(evento: Evento, estado: string) {
    if (estado === evento.estado) return;
    try {
      setError("");
      setMensaje("");
      await EventosService.actualizar(evento.id_evento, { estado });
      setMensaje(`Estado del evento actualizado a ${estado}.`);
      await Promise.all([cargar(), cargarResumen()]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar el estado del evento.");
    }
  }

  async function eliminar(id: number) {
    if (!window.confirm("¿Deseas eliminar este evento?")) return;
    try {
      setError("");
      setMensaje("");
      await EventosService.eliminar(id);
      setMensaje("Evento eliminado correctamente.");
      await Promise.all([cargar(), cargarResumen()]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar el evento.");
    }
  }

  const estadosDisponibles = form.id
    ? [form.estado, ...(TRANSICIONES[form.estado] ?? [])]
    : ESTADOS;
  const esCliente = rol === "CLIENTE";

  const eventosFiltrados = eventos.filter((evento) => {
    if (filtroEstado && evento.estado !== filtroEstado) return false;
    if (filtroTipo && !(evento.tipoEvento ?? "").toLowerCase().includes(filtroTipo.toLowerCase())) return false;
    const inicio = (evento.fechaInicio ?? "").slice(0, 10);
    const fin = (evento.fechaFin ?? "").slice(0, 10);
    if (filtroDesde && fin && fin < filtroDesde) return false;
    if (filtroHasta && inicio && inicio > filtroHasta) return false;
    return true;
  });

  // ------------------------------------------------------------------
  // Estadísticas calculadas con el listado actual (respeta los filtros)
  // ------------------------------------------------------------------
  const totalListados = eventosFiltrados.length;
  const conteoEstados = ESTADOS
    .map((estado) => ({ estado, total: eventosFiltrados.filter((evento) => (evento.estado ?? "") === estado).length }))
    .filter((fila) => fila.total > 0);
  const conteoTipos = Object.entries(
    eventosFiltrados.reduce<Record<string, number>>((acumulado, evento) => {
      const clave = evento.tipoEvento?.trim() || "Sin tipo";
      acumulado[clave] = (acumulado[clave] ?? 0) + 1;
      return acumulado;
    }, {}),
  )
    .map(([tipo, total]) => ({ tipo, total }))
    .sort((a, b) => b.total - a.total || (a.tipo < b.tipo ? -1 : 1));
  const conteoCanchas = Object.entries(
    eventosFiltrados.reduce<Record<string, number>>((acumulado, evento) => {
      (evento.canchas ?? []).forEach((cancha) => {
        const clave = nombreCancha(cancha);
        acumulado[clave] = (acumulado[clave] ?? 0) + 1;
      });
      return acumulado;
    }, {}),
  )
    .map(([cancha, total]) => ({ cancha, total }))
    .sort((a, b) => b.total - a.total || (a.cancha < b.cancha ? -1 : 1));
  const conteoMeses = Object.entries(
    eventosFiltrados.reduce<Record<string, number>>((acumulado, evento) => {
      const mes = (evento.fechaInicio ?? "").slice(0, 7);
      if (mes) acumulado[mes] = (acumulado[mes] ?? 0) + 1;
      return acumulado;
    }, {}),
  )
    .map(([mes, total]) => ({ mes, total }))
    .sort((a, b) => (a.mes < b.mes ? -1 : 1))
    .slice(-8);
  const finalizados = conteoEstados.find((fila) => fila.estado === "FINALIZADO")?.total ?? 0;
  const pctFinalizados = totalListados ? Math.round((finalizados / totalListados) * 100) : 0;
  const duracionPromedio = totalListados
    ? eventosFiltrados.reduce((suma, evento) => suma + horasDe(evento), 0) / totalListados
    : 0;
  const canchasEnUso = new Set(
    eventosFiltrados.flatMap((evento) => (evento.canchas ?? []).map(fechaCancha)).filter(Boolean),
  ).size;
  const maxTipo = Math.max(...conteoTipos.map((fila) => fila.total), 1);
  const maxCancha = Math.max(...conteoCanchas.map((fila) => fila.total), 1);
  const maxMes = Math.max(...conteoMeses.map((fila) => fila.total), 1);

  // Arcos del donut de estados
  const circunferencia = 2 * Math.PI * 42;
  let desplazamiento = 0;
  const arcosEstados = totalListados
    ? conteoEstados.map((fila) => {
        const longitud = (fila.total / totalListados) * circunferencia;
        const arco = (
          <circle
            key={fila.estado}
            cx="55"
            cy="55"
            r="42"
            fill="none"
            stroke={COLOR_GRAFICO_ESTADO[fila.estado] ?? "#94a3b8"}
            strokeWidth="16"
            strokeDasharray={`${longitud} ${circunferencia - longitud}`}
            strokeDashoffset={-desplazamiento}
            transform="rotate(-90 55 55)"
          />
        );
        desplazamiento += longitud;
        return arco;
      })
    : [];

  return (
    <main style={{ minHeight: "100vh", background: "#f8fafc" }}>
      <header style={{ background: "#198754", color: "white", padding: "16px 32px", fontWeight: 700 }}>Sistema de Reservas</header>
      <div style={{ maxWidth: 1180, margin: "0 auto", padding: "32px" }}>
        <Link href="/portal" style={{ color: "#146c43", textDecoration: "none" }}>← Volver al portal</Link>
        <h1 style={{ color: "#173525", margin: "20px 0 5px" }}>{esCliente ? "Eventos" : "Gestión de eventos"}</h1>
        <p style={{ color: "#64748b", marginTop: 0 }}>
          {esCliente
            ? "Consulta los próximos eventos y las canchas donde se realizarán."
            : `Administra eventos sociales y su relación con las canchas deportivas. Rol: ${rol.toLowerCase()}.`}
        </p>

        {error && <div role="alert" style={{ background: "#fff1f2", border: "1px solid #fecdd3", color: "#9f1239", padding: "12px 16px", borderRadius: 8, margin: "18px 0" }}>⚠️ {error}</div>}
        {mensaje && <div role="status" style={{ background: "#ecfdf5", border: "1px solid #bbf7d0", color: "#166534", padding: "12px 16px", borderRadius: 8, margin: "18px 0" }}>✓ {mensaje}</div>}

        {/* ① CREAR / EDITAR — siempre arriba */}
        {!esCliente && <section ref={formRef} style={cardStyle} aria-labelledby="crear-title">
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <h2 id="crear-title" style={{ margin: 0, color: "#173525", fontSize: "1.15rem" }}>
              {mostrarFormulario ? (form.id ? `Editar evento #${form.id}` : "Nuevo evento") : "Crear un evento"}
            </h2>
            {!mostrarFormulario && (
              <button type="button" onClick={abrirCrear} style={buttonStyle}>+ Nuevo evento</button>
            )}
          </div>

          {mostrarFormulario ? (
            <form onSubmit={guardar} style={{ marginTop: 16 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(230px,1fr))", gap: 14, alignItems: "end" }}>
                <label style={labelStyle}>Nombre<input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} required maxLength={150} style={inputStyle} /></label>
                <label style={labelStyle}>Tipo<input list="tipos-evento" value={form.tipo_evento} onChange={(e) => setForm({ ...form, tipo_evento: e.target.value })} required maxLength={100} style={inputStyle} /></label>
                <datalist id="tipos-evento">{TIPOS_SUGERIDOS.map((tipo) => <option key={tipo} value={tipo} />)}</datalist>
                <label style={labelStyle}>Fecha inicio<input type="date" value={form.fecha_inicio} min={form.id ? undefined : hoyISO()} onChange={(e) => setForm({ ...form, fecha_inicio: e.target.value, fecha_fin: form.fecha_fin || e.target.value })} required style={inputStyle} /></label>
                <label style={labelStyle}>Fecha fin<input type="date" value={form.fecha_fin} min={form.fecha_inicio || undefined} onChange={(e) => setForm({ ...form, fecha_fin: e.target.value })} required style={inputStyle} /></label>
                <label style={labelStyle}>Hora inicial<input type="time" value={form.hora_inicio} onChange={(e) => setForm({ ...form, hora_inicio: e.target.value })} required style={inputStyle} /></label>
                <label style={labelStyle}>Hora final<input type="time" value={form.hora_fin} onChange={(e) => setForm({ ...form, hora_fin: e.target.value })} required style={inputStyle} /></label>
                <label style={labelStyle}>Estado
                  <select value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value })} style={inputStyle}>
                    {estadosDisponibles.map((estado) => <option key={estado} value={estado}>{estado}</option>)}
                  </select>
                </label>
              </div>
              <label style={{ ...labelStyle, display: "block", marginTop: 14 }}>Descripción<textarea value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} rows={2} style={inputStyle} /></label>
              <fieldset style={{ border: "1px solid #d8eee0", borderRadius: 8, marginTop: 14, padding: 12 }}>
                <legend style={{ color: "#365b47", fontSize: 13, padding: "0 6px" }}>Canchas del evento</legend>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 8 }}>
                  {canchas.length ? canchas.map((cancha) => (
                    <label key={cancha.cod_cancha} style={{ display: "flex", alignItems: "center", gap: 8, color: "#294737", fontSize: 14 }}>
                      <input type="checkbox" checked={form.cod_canchas.includes(cancha.cod_cancha)} onChange={() => alternarCancha(cancha.cod_cancha)} />
                      {cancha.nombre || `Cancha ${cancha.cod_cancha}`}
                    </label>
                  )) : <span style={{ color: "#64748b", fontSize: 13 }}>No hay canchas registradas.</span>}
                </div>
              </fieldset>
              <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
                <button type="submit" disabled={guardando} style={{ ...buttonStyle, opacity: guardando ? 0.7 : 1 }}>{guardando ? "Guardando…" : form.id ? "Guardar cambios" : "Crear evento"}</button>
                <button type="button" onClick={() => { setMostrarFormulario(false); limpiarFormulario(); }} style={buttonSecundario}>Cancelar</button>
              </div>
            </form>
          ) : (
            <p style={{ ...textoSinDatos, marginTop: 10 }}>
              Registra torneos, amistosos y actividades de las canchas. Al guardar se valida que no choque con otro evento ni con una reserva activa.
            </p>
          )}
        </section>}

        {/* ② RESUMEN Y ESTADÍSTICAS */}
        <section style={cardStyle} aria-labelledby="resumen-title">
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "end", gap: 12 }}>
            <div>
              <h2 id="resumen-title" style={{ margin: "0 0 4px", color: "#173525", fontSize: "1.15rem" }}>Resumen de eventos</h2>
              <p style={{ margin: 0, color: "#64748b", fontSize: 13 }}>Eventos cuyo rango de fechas intersecta el período seleccionado.</p>
            </div>
            <div style={{ display: "flex", gap: 10, alignItems: "end", flexWrap: "wrap" }}>
              <label style={labelStyle}>Desde<input type="date" value={rangoResumen.desde} onChange={(e) => setRangoResumen({ ...rangoResumen, desde: e.target.value })} style={inputStyle} /></label>
              <label style={labelStyle}>Hasta<input type="date" value={rangoResumen.hasta} onChange={(e) => setRangoResumen({ ...rangoResumen, hasta: e.target.value })} style={inputStyle} /></label>
              <button type="button" onClick={cargarResumen} disabled={cargandoResumen} style={{ ...buttonSecundario, opacity: cargandoResumen ? 0.7 : 1 }}>{cargandoResumen ? "Consultando…" : "Consultar"}</button>
            </div>
          </div>
          {resumen && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", gap: 18, marginTop: 18 }}>
              <div>
                <p style={{ margin: "0 0 8px", color: "#365b47", fontWeight: 600 }}>Total: {resumen.totalEventos}</p>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead><tr style={{ background: "#eaf6ee" }}><th style={thStyle}>Estado</th><th style={thStyle}>Total</th></tr></thead>
                  <tbody>
                    {resumen.porEstado.length ? resumen.porEstado.map((fila) => (
                      <tr key={fila.estado} style={{ borderTop: "1px solid #e2e8f0" }}>
                        <td style={tdStyle}><span style={{ ...colorEstado(fila.estado), borderRadius: 999, padding: "2px 10px", fontSize: 12, fontWeight: 700 }}>{fila.estado}</span></td>
                        <td style={tdStyle}>{fila.total}</td>
                      </tr>
                    )) : <tr><td colSpan={2} style={{ ...tdStyle, color: "#64748b" }}>Sin eventos en el período.</td></tr>}
                  </tbody>
                </table>
              </div>
              <div>
                <p style={{ margin: "0 0 8px", color: "#365b47", fontWeight: 600 }}>Por tipo</p>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead><tr style={{ background: "#eaf6ee" }}><th style={thStyle}>Tipo</th><th style={thStyle}>Total</th></tr></thead>
                  <tbody>
                    {resumen.porTipo.length ? resumen.porTipo.map((fila) => (
                      <tr key={fila.tipo} style={{ borderTop: "1px solid #e2e8f0" }}><td style={tdStyle}>{fila.tipo}</td><td style={tdStyle}>{fila.total}</td></tr>
                    )) : <tr><td colSpan={2} style={{ ...tdStyle, color: "#64748b" }}>Sin datos.</td></tr>}
                  </tbody>
                </table>
              </div>
              <div>
                <p style={{ margin: "0 0 8px", color: "#365b47", fontWeight: 600 }}>Uso de canchas</p>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead><tr style={{ background: "#eaf6ee" }}><th style={thStyle}>Cancha</th><th style={thStyle}>Eventos</th></tr></thead>
                  <tbody>
                    {resumen.porCancha.length ? resumen.porCancha.map((fila) => (
                      <tr key={fila.cancha} style={{ borderTop: "1px solid #e2e8f0" }}>
                        <td style={tdStyle}>{fila.cancha}</td>
                        <td style={tdStyle}>
                          <span style={{ display: "inline-block", height: 8, width: Math.min(120, fila.eventos * 24), background: "#198754", borderRadius: 4, marginRight: 8, verticalAlign: "middle" }} />
                          {fila.eventos}
                        </td>
                      </tr>
                    )) : <tr><td colSpan={2} style={{ ...tdStyle, color: "#64748b" }}>Sin datos.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Indicadores + gráficos sobre la lista actual */}
          <h3 style={{ margin: "26px 0 4px", color: "#173525", fontSize: "1rem" }}>Estadísticas del listado</h3>
          <p style={{ margin: "0 0 14px", color: "#64748b", fontSize: 13 }}>Calculadas con los eventos de la tabla (responden a los filtros de abajo).</p>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 12 }}>
            {[
              { etiqueta: "Eventos listados", valor: String(totalListados) },
              { etiqueta: "Canchas en uso", valor: String(canchasEnUso) },
              { etiqueta: "Duración promedio", valor: `${duracionPromedio.toFixed(1)} h` },
              { etiqueta: "Finalizados", valor: `${pctFinalizados}%` },
            ].map((kpi) => (
              <div key={kpi.etiqueta} style={{ background: "#f8fafc", border: "1px solid #d8eee0", borderRadius: 8, padding: 12 }}>
                <p style={{ margin: 0, color: "#64748b", fontSize: 12 }}>{kpi.etiqueta}</p>
                <p style={{ margin: "4px 0 0", color: "#173525", fontSize: 22, fontWeight: 700 }}>{kpi.valor}</p>
              </div>
            ))}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))", gap: 18, marginTop: 18 }}>
            <div style={tarjetaGrafico}>
              <h3 style={tituloGrafico}>Distribución por estado</h3>
              {totalListados ? (
                <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
                  <svg width="120" height="120" viewBox="0 0 110 110" role="img" aria-label="Distribución de eventos por estado">
                    <circle cx="55" cy="55" r="42" fill="none" stroke="#eef2f7" strokeWidth="16" />
                    {arcosEstados}
                    <text x="55" y="52" textAnchor="middle" fontSize="20" fontWeight="700" fill="#173525">{totalListados}</text>
                    <text x="55" y="68" textAnchor="middle" fontSize="9" fill="#64748b">eventos</text>
                  </svg>
                  <div>
                    {conteoEstados.map((fila) => (
                      <div key={fila.estado} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6, fontSize: 13, color: "#294737" }}>
                        <span style={{ width: 10, height: 10, borderRadius: 3, background: COLOR_GRAFICO_ESTADO[fila.estado] ?? "#94a3b8" }} />
                        <span>{fila.estado}</span>
                        <strong>{fila.total}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              ) : <p style={textoSinDatos}>Sin datos para graficar.</p>}
            </div>

            <div style={tarjetaGrafico}>
              <h3 style={tituloGrafico}>Eventos por tipo</h3>
              {conteoTipos.length ? conteoTipos.map((fila) => (
                <div key={fila.tipo} style={{ marginBottom: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "#294737" }}>
                    <span>{fila.tipo}</span>
                    <strong>{fila.total}</strong>
                  </div>
                  <div style={{ height: 8, background: "#eef2f7", borderRadius: 4, marginTop: 3 }}>
                    <div style={{ height: 8, width: `${(fila.total / maxTipo) * 100}%`, background: "#198754", borderRadius: 4 }} />
                  </div>
                </div>
              )) : <p style={textoSinDatos}>Sin datos para graficar.</p>}
            </div>

            <div style={tarjetaGrafico}>
              <h3 style={tituloGrafico}>Uso de canchas</h3>
              {conteoCanchas.length ? conteoCanchas.map((fila) => (
                <div key={fila.cancha} style={{ marginBottom: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "#294737" }}>
                    <span>{fila.cancha}</span>
                    <strong>{fila.total}</strong>
                  </div>
                  <div style={{ height: 8, background: "#eef2f7", borderRadius: 4, marginTop: 3 }}>
                    <div style={{ height: 8, width: `${(fila.total / maxCancha) * 100}%`, background: "#0d9488", borderRadius: 4 }} />
                  </div>
                </div>
              )) : <p style={textoSinDatos}>Sin datos para graficar.</p>}
            </div>

            <div style={tarjetaGrafico}>
              <h3 style={tituloGrafico}>Eventos por mes</h3>
              {conteoMeses.length ? (
                <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 130 }}>
                  {conteoMeses.map((fila) => (
                    <div key={fila.mes} style={{ flex: 1, textAlign: "center", minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#14532d" }}>{fila.total}</span>
                      <div style={{ height: 90, display: "flex", alignItems: "flex-end" }}>
                        <div title={`${fila.mes}: ${fila.total}`} style={{ width: "100%", height: Math.max(4, (fila.total / maxMes) * 90), background: "#198754", borderRadius: "4px 4px 0 0" }} />
                      </div>
                      <span style={{ display: "block", fontSize: 11, color: "#64748b", marginTop: 4 }}>{etiquetaMes(fila.mes)}</span>
                    </div>
                  ))}
                </div>
              ) : <p style={textoSinDatos}>Sin datos para graficar.</p>}
            </div>
          </div>
        </section>

        {/* ③ FILTROS */}
        <div style={{ ...cardStyle, display: "flex", flexWrap: "wrap", gap: 14, alignItems: "end" }}>
          <label style={labelStyle}>Estado
            <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)} style={inputStyle}>
              <option value="">Todos</option>
              {ESTADOS.map((estado) => <option key={estado} value={estado}>{estado}</option>)}
            </select>
          </label>
          <label style={labelStyle}>Tipo<input value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)} placeholder="Filtrar por tipo" style={inputStyle} /></label>
          <label style={labelStyle}>Desde<input type="date" value={filtroDesde} onChange={(e) => setFiltroDesde(e.target.value)} style={inputStyle} /></label>
          <label style={labelStyle}>Hasta<input type="date" value={filtroHasta} onChange={(e) => setFiltroHasta(e.target.value)} style={inputStyle} /></label>
          <button type="button" onClick={() => { setFiltroEstado(""); setFiltroTipo(""); setFiltroDesde(""); setFiltroHasta(""); }} style={buttonSecundario}>Limpiar</button>
        </div>

        {/* ④ TABLA */}
        {loading ? (
          <div style={{ background: "white", padding: 24, borderRadius: 10, color: "#64748b" }}>Cargando eventos...</div>
        ) : (
          <div style={{ background: "white", borderRadius: 10, overflowX: "auto", boxShadow: "0 1px 3px rgba(0,0,0,.06)" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "#eaf6ee" }}>
                  <th style={thStyle}>#</th>
                  <th style={thStyle}>Nombre</th>
                  <th style={thStyle}>Tipo</th>
                  <th style={thStyle}>Fechas</th>
                  <th style={thStyle}>Horas</th>
                  <th style={thStyle}>Canchas</th>
                  <th style={thStyle}>Estado</th>
                  <th style={thStyle}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {eventosFiltrados.map((evento) => (
                  <tr key={evento.id_evento} style={{ borderTop: "1px solid #e2e8f0" }}>
                    <td style={tdStyle}>#{evento.id_evento}</td>
                    <td style={tdStyle}>{evento.nombre ?? "—"}</td>
                    <td style={tdStyle}>{evento.tipoEvento ?? "—"}</td>
                    <td style={tdStyle}>{(evento.fechaInicio ?? "—").slice(0, 10)} → {(evento.fechaFin ?? "—").slice(0, 10)}</td>
                    <td style={tdStyle}>{(evento.horaInicio ?? "—").slice(0, 5)} – {(evento.horaFin ?? "—").slice(0, 5)}</td>
                    <td style={tdStyle}>{(evento.canchas ?? []).map(nombreCancha).join(", ") || "—"}</td>
                    <td style={tdStyle}>
                      {esCliente ? (
                        <span style={{ ...colorEstado(evento.estado ?? ""), borderRadius: 999, padding: "4px 10px", fontSize: 12, fontWeight: 700 }}>{evento.estado}</span>
                      ) : (
                        <select value={evento.estado ?? ""} onChange={(e) => cambiarEstado(evento, e.target.value)} style={{ ...inputStyle, marginTop: 0, padding: "4px 8px", fontSize: 12, fontWeight: 700, ...colorEstado(evento.estado ?? "") }}>
                          {[evento.estado, ...(TRANSICIONES[evento.estado ?? ""] ?? [])].filter((estado): estado is string => Boolean(estado)).map((estado) => <option key={estado} value={estado}>{estado}</option>)}
                        </select>
                      )}
                    </td>
                    <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>
                      <button type="button" onClick={() => setDetalle(evento)} style={{ background: "transparent", border: 0, color: "#146c43", cursor: "pointer", fontWeight: 600, marginRight: 10 }}>Ver</button>
                      {!esCliente && <>
                        <button type="button" onClick={() => iniciarEdicion(evento)} style={{ background: "transparent", border: 0, color: "#1d4ed8", cursor: "pointer", fontWeight: 600, marginRight: 10 }}>Editar</button>
                        <button type="button" onClick={() => eliminar(evento.id_evento)} style={{ background: "transparent", border: 0, color: "#b91c1c", cursor: "pointer", fontWeight: 600 }}>Eliminar</button>
                      </>}
                    </td>
                  </tr>
                ))}
                {eventosFiltrados.length === 0 && <tr><td colSpan={8} style={{ padding: 28, textAlign: "center", color: "#64748b" }}>No hay eventos que coincidan con los filtros.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {detalle && (
        <div onClick={() => setDetalle(null)} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.45)", display: "grid", placeItems: "center", padding: 20, zIndex: 50 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: "white", borderRadius: 12, padding: 24, width: "min(560px,100%)", maxHeight: "85vh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", gap: 12 }}>
              <h2 style={{ margin: 0, color: "#173525" }}>{detalle.nombre}</h2>
              <span style={{ ...colorEstado(detalle.estado ?? ""), borderRadius: 999, padding: "3px 12px", fontSize: 12, fontWeight: 700 }}>{detalle.estado}</span>
            </div>
            <dl style={{ margin: "18px 0 0", color: "#294737" }}>
              <dt style={{ fontWeight: 600 }}>Tipo</dt><dd style={{ margin: "0 0 10px" }}>{detalle.tipoEvento ?? "—"}</dd>
              <dt style={{ fontWeight: 600 }}>Fechas</dt><dd style={{ margin: "0 0 10px" }}>{(detalle.fechaInicio ?? "—").slice(0, 10)} → {(detalle.fechaFin ?? "—").slice(0, 10)}</dd>
              <dt style={{ fontWeight: 600 }}>Horas</dt><dd style={{ margin: "0 0 10px" }}>{(detalle.horaInicio ?? "—").slice(0, 5)} – {(detalle.horaFin ?? "—").slice(0, 5)}</dd>
              <dt style={{ fontWeight: 600 }}>Canchas</dt><dd style={{ margin: "0 0 10px" }}>{(detalle.canchas ?? []).map(nombreCancha).join(", ") || "—"}</dd>
              <dt style={{ fontWeight: 600 }}>Descripción</dt><dd style={{ margin: "0 0 10px" }}>{detalle.descripcion || "—"}</dd>
              <dt style={{ fontWeight: 600 }}>Administrador</dt><dd style={{ margin: "0 0 10px" }}>{detalle.administrador?.nombres ?? detalle.administrador?.correo ?? "—"}</dd>
            </dl>
            <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
              {!esCliente && <button type="button" onClick={() => { setDetalle(null); iniciarEdicion(detalle); }} style={buttonStyle}>Editar</button>}
              <button type="button" onClick={() => setDetalle(null)} style={buttonSecundario}>Cerrar</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
