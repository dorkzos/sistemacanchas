"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CanchasService, DisponibilidadService, ReservasService, type HorarioApi } from "@/services/api";

type Reserva = {
  id_reserva: number;
  fecha_reserva?: string;
  estado?: string;
  detalles?: Array<{ cancha?: { nombreCancha?: string }; hora_inicio?: string; hora_fin?: string }>;
};

type Cancha = { cod_cancha: number; nombre: string };
type Horario = Pick<HorarioApi, "cod_horario" | "hora_inicio" | "hora_fin">;
const hoy = () => new Date().toISOString().slice(0, 10);

export default function ReservasPage() {
  const router = useRouter();
  const [rol, setRol] = useState("CLIENTE");
  const [usuarioId, setUsuarioId] = useState("");
  const [reservas, setReservas] = useState<Reserva[]>([]);
  const [canchas, setCanchas] = useState<Cancha[]>([]);
  const [horarios, setHorarios] = useState<Horario[]>([]);
  const [disponibilidadConsultada, setDisponibilidadConsultada] = useState(false);
  const [cargandoHorarios, setCargandoHorarios] = useState(false);
  const solicitudDisponibilidad = useRef(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [form, setForm] = useState({ fecha: hoy(), cancha: "", inicio: "08:00", fin: "09:00" });

  async function cargar(actualRol: string) {
    try {
      setLoading(true); setError("");
      const [data, disponibles] = await Promise.all([
        ReservasService.listar<Reserva>(actualRol === "CLIENTE"),
        actualRol === "CLIENTE" ? CanchasService.getDisponibles<Cancha>() : Promise.resolve([] as Cancha[]),
      ]);
      setReservas(data); setCanchas(disponibles);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar las reservas.");
    } finally { setLoading(false); }
  }

  useEffect(() => {
    const token = window.localStorage.getItem("access_token") ?? window.localStorage.getItem("token");
    const raw = window.localStorage.getItem("usuario");
    if (!token || !raw) { router.replace("/login"); return; }
    try {
      const usuario = JSON.parse(raw) as { id?: string; rol?: string };
      const actualRol = usuario.rol ?? "CLIENTE";
      setRol(actualRol); setUsuarioId(usuario.id ?? ""); cargar(actualRol);
    } catch {
      window.localStorage.removeItem("usuario"); window.localStorage.removeItem("access_token"); router.replace("/login");
    }
  }, [router]);

  async function crear(event: FormEvent) {
    event.preventDefault();
    if (!usuarioId || !form.cancha) { setError("Selecciona una cancha y verifica que la sesión tenga un usuario válido."); return; }
    if (cargandoHorarios || !disponibilidadConsultada) { setError("Espera a que se verifique la disponibilidad de la cancha."); return; }
    try {
      setMensaje(""); setError("");
      await ReservasService.crear({ id_usuario: usuarioId, fecha_reserva: form.fecha, cod_cancha: Number(form.cancha), hora_inicio: form.inicio, hora_fin: form.fin });
      setMensaje("Reserva registrada correctamente."); await cargar(rol);
    } catch (err: unknown) { setError(err instanceof Error ? err.message : "No se pudo crear la reserva."); }
  }

  async function seleccionarCancha(codCancha: string) {
    const solicitudActual = ++solicitudDisponibilidad.current;
    setForm((actual) => ({ ...actual, cancha: codCancha, inicio: "08:00", fin: "09:00" }));
    setHorarios([]);
    setError("");
    setDisponibilidadConsultada(!codCancha);
    if (!codCancha) { setCargandoHorarios(false); return; }

    setCargandoHorarios(true);
    try {
      const configurados = await DisponibilidadService.listar<Horario>(Number(codCancha));
      if (solicitudActual !== solicitudDisponibilidad.current) return;
      setHorarios(configurados);
      setDisponibilidadConsultada(true);
      if (configurados.length > 0) {
        setForm((actual) => ({
          ...actual,
          cancha: codCancha,
          inicio: (configurados[0].hora_inicio ?? '08:00').slice(0, 5),
          fin: (configurados[0].hora_fin ?? '09:00').slice(0, 5),
        }));
      }
    } catch (err: unknown) {
      if (solicitudActual !== solicitudDisponibilidad.current) return;
      setDisponibilidadConsultada(false);
      setError(err instanceof Error ? err.message : "No se pudo consultar la disponibilidad de la cancha.");
    } finally {
      if (solicitudActual === solicitudDisponibilidad.current) setCargandoHorarios(false);
    }
  }

  async function cancelar(id: number) {
    if (!window.confirm("¿Deseas cancelar esta reserva?")) return;
    try { setError(""); await ReservasService.cancelar(id); setMensaje("Reserva cancelada correctamente."); await cargar(rol); }
    catch (err: unknown) { setError(err instanceof Error ? err.message : "No se pudo cancelar la reserva."); }
  }

  return <main style={{ minHeight: "100vh", background: "#f8fafc" }}>
    <header style={{ background: "#198754", color: "white", padding: "16px 32px", fontWeight: 700 }}>Sistema de Reservas</header>
    <div style={{ maxWidth: 1180, margin: "0 auto", padding: "32px" }}>
      <Link href="/portal" style={{ color: "#146c43", textDecoration: "none" }}>← Volver al portal</Link>
      <h1 style={{ color: "#173525", margin: "20px 0 5px" }}>Gestión de reservas</h1>
      <p style={{ color: "#64748b", marginTop: 0 }}>{rol === "CLIENTE" ? "Solicita una reserva y consulta tus solicitudes." : "Consulta las reservas registradas y su estado."}</p>
      {error && <div role="alert" style={{ background: "#fff1f2", border: "1px solid #fecdd3", color: "#9f1239", padding: "12px 16px", borderRadius: 8, margin: "18px 0" }}>⚠️ {error}</div>}
      {mensaje && <div role="status" style={{ background: "#ecfdf5", border: "1px solid #bbf7d0", color: "#166534", padding: "12px 16px", borderRadius: 8, margin: "18px 0" }}>✓ {mensaje}</div>}
      {rol === "CLIENTE" && <form onSubmit={crear} style={{ background: "white", border: "1px solid #d8eee0", borderRadius: 10, padding: 20, margin: "22px 0", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 14, alignItems: "end" }}>
        <label style={{ color: "#365b47", fontSize: 13 }}>Fecha<input type="date" min={hoy()} value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })} required style={{ display: "block", width: "100%", padding: 9, marginTop: 5, border: "1px solid #b7d7c4", borderRadius: 7 }} /></label>
        <label style={{ color: "#365b47", fontSize: 13 }}>Cancha<select value={form.cancha} onChange={(e) => void seleccionarCancha(e.target.value)} required style={{ display: "block", width: "100%", padding: 9, marginTop: 5, border: "1px solid #b7d7c4", borderRadius: 7 }}><option value="">Selecciona...</option>{canchas.map((cancha) => <option key={cancha.cod_cancha} value={cancha.cod_cancha}>{cancha.nombre || `Cancha #${cancha.cod_cancha}`}</option>)}</select></label>
        {cargandoHorarios ? <p role="status" style={{ color: "#64748b", margin: 0 }}>Consultando horarios configurados…</p> : horarios.length > 0 ? <label style={{ color: "#365b47", fontSize: 13 }}>Franja horaria<select value={`${form.inicio}|${form.fin}`} onChange={(e) => { const [inicio, fin] = e.target.value.split("|"); setForm({ ...form, inicio, fin }); }} required style={{ display: "block", width: "100%", padding: 9, marginTop: 5, border: "1px solid #b7d7c4", borderRadius: 7 }}>{horarios.map((horario) => <option key={horario.cod_horario} value={`${(horario.hora_inicio ?? '').slice(0, 5)}|${(horario.hora_fin ?? '').slice(0, 5)}`}>{(horario.hora_inicio ?? '—').slice(0, 5)} – {(horario.hora_fin ?? '—').slice(0, 5)}</option>)}</select></label> : <>
          <label style={{ color: "#365b47", fontSize: 13 }}>Desde<input type="time" value={form.inicio} onChange={(e) => setForm({ ...form, inicio: e.target.value })} required style={{ display: "block", width: "100%", padding: 9, marginTop: 5, border: "1px solid #b7d7c4", borderRadius: 7 }} /></label>
          <label style={{ color: "#365b47", fontSize: 13 }}>Hasta<input type="time" value={form.fin} onChange={(e) => setForm({ ...form, fin: e.target.value })} required style={{ display: "block", width: "100%", padding: 9, marginTop: 5, border: "1px solid #b7d7c4", borderRadius: 7 }} /></label>
        </>}
        <button type="submit" disabled={cargandoHorarios || !disponibilidadConsultada} style={{ background: cargandoHorarios || !disponibilidadConsultada ? "#94a3b8" : "#198754", color: "white", border: 0, borderRadius: 7, padding: "10px 16px", fontWeight: 700, cursor: cargandoHorarios || !disponibilidadConsultada ? "not-allowed" : "pointer" }}>Solicitar reserva</button>
        {form.cancha && disponibilidadConsultada && horarios.length === 0 && <p style={{ gridColumn: "1 / -1", margin: 0, color: "#854d0e", background: "#fffbeb", padding: 12, borderRadius: 7 }}>Esta cancha no tiene franjas configuradas. Para conservar el comportamiento actual, se permite ingresar el horario manualmente; confirma que corresponda a la operación de la cancha.</p>}
        <p style={{ gridColumn: "1 / -1", margin: 0, color: "#64748b", fontSize: 13 }}>El cálculo vigente cobra una hora por cancha. La duración elegida no incrementa automáticamente el subtotal.</p>
      </form>}
      {loading ? <div style={{ background: "white", padding: 24, borderRadius: 10, color: "#64748b" }}>Cargando reservas...</div> : <div style={{ background: "white", borderRadius: 10, overflowX: "auto", boxShadow: "0 1px 3px rgba(0,0,0,.06)" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}><thead><tr style={{ background: "#eaf6ee", textAlign: "left" }}><th style={{ padding: "13px 15px", color: "#14532d" }}>Reserva</th><th style={{ padding: "13px 15px", color: "#14532d" }}>Fecha</th><th style={{ padding: "13px 15px", color: "#14532d" }}>Cancha y horario</th><th style={{ padding: "13px 15px", color: "#14532d" }}>Estado</th><th style={{ padding: "13px 15px", color: "#14532d" }}>Acción</th></tr></thead><tbody>{reservas.map((reserva) => <tr key={reserva.id_reserva ?? Math.random()} style={{ borderTop: "1px solid #e2e8f0" }}><td style={{ padding: "13px 15px" }}>#{reserva.id_reserva ?? '—'}</td><td style={{ padding: "13px 15px" }}>{reserva.fecha_reserva ? new Date(reserva.fecha_reserva).toLocaleDateString("es-BO") : "—"}</td><td style={{ padding: "13px 15px" }}>{reserva.detalles?.map((detalle) => `${detalle.cancha?.nombreCancha ?? "Cancha"} (${detalle.hora_inicio ?? "—"}-${detalle.hora_fin ?? "—"})`).join(", ") || "—"}</td><td style={{ padding: "13px 15px" }}>{reserva.estado ?? "—"}</td><td style={{ padding: "13px 15px" }}>{reserva.estado !== "CANCELADO" && <button onClick={() => cancelar(reserva.id_reserva)} style={{ background: "transparent", border: 0, color: "#b91c1c", cursor: "pointer", fontWeight: 600 }}>Cancelar</button>}</td></tr>)}{reservas.length === 0 && <tr><td colSpan={5} style={{ padding: 28, textAlign: "center", color: "#64748b" }}>No hay reservas disponibles.</td></tr>}</tbody></table>
      </div>}
    </div>
  </main>;
}
