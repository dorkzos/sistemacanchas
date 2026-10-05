"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EventosService } from "@/services/api";

type Evento = { id_evento: number; nombre?: string; tipoEvento?: string; fechaInicio?: string; fechaFin?: string; horaInicio?: string; horaFin?: string; estado?: string };

export default function EventosPage() {
  const router = useRouter();
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [rol, setRol] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [form, setForm] = useState({ nombre: "", tipo_evento: "Torneo", fecha_inicio: "", fecha_fin: "", hora_inicio: "08:00", hora_fin: "18:00", estado: "PROGRAMADO", cod_canchas: "" });

  async function cargar() {
    try { setLoading(true); setError(""); setEventos(await EventosService.listar<Evento>()); }
    catch (err: unknown) { setError(err instanceof Error ? err.message : "No se pudieron cargar los eventos."); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    const token = window.localStorage.getItem("access_token") ?? window.localStorage.getItem("token");
    const raw = window.localStorage.getItem("usuario");
    if (!token || !raw) { router.replace("/login"); return; }
    try { const usuario = JSON.parse(raw) as { rol?: string }; if (usuario.rol !== "ADMINISTRADOR" && usuario.rol !== "EMPLEADO") { router.replace("/portal"); return; } setRol(usuario.rol); cargar(); }
    catch { window.localStorage.removeItem("usuario"); window.localStorage.removeItem("access_token"); router.replace("/login"); }
  }, [router]);

  async function crear(event: FormEvent) {
    event.preventDefault();
    try { setError(""); setMensaje(""); await EventosService.crear({ ...form, cod_canchas: form.cod_canchas.split(",").map((value) => Number(value.trim())).filter(Boolean) }); setMensaje("Evento creado correctamente."); setForm({ nombre: "", tipo_evento: "Torneo", fecha_inicio: "", fecha_fin: "", hora_inicio: "08:00", hora_fin: "18:00", estado: "PROGRAMADO", cod_canchas: "" }); await cargar(); }
    catch (err: unknown) { setError(err instanceof Error ? err.message : "No se pudo crear el evento."); }
  }

  async function eliminar(id: number) {
    if (!window.confirm("¿Deseas eliminar este evento?")) return;
    try { await EventosService.eliminar(id); setMensaje("Evento eliminado correctamente."); await cargar(); }
    catch (err: unknown) { setError(err instanceof Error ? err.message : "No se pudo eliminar el evento."); }
  }

  return <main style={{ minHeight: "100vh", background: "#f8fafc" }}><header style={{ background: "#198754", color: "white", padding: "16px 32px", fontWeight: 700 }}>Sistema de Reservas</header><div style={{ maxWidth: 1180, margin: "0 auto", padding: "32px" }}><Link href="/portal" style={{ color: "#146c43", textDecoration: "none" }}>← Volver al portal</Link><h1 style={{ color: "#173525", margin: "20px 0 5px" }}>Gestión de eventos</h1><p style={{ color: "#64748b", marginTop: 0 }}>Administra eventos sociales y su relación con las canchas deportivas. Rol: {typeof rol === "string" && rol ? rol.toLowerCase() : "—"}.</p>{error && <div role="alert" style={{ background: "#fff1f2", border: "1px solid #fecdd3", color: "#9f1239", padding: "12px 16px", borderRadius: 8, margin: "18px 0" }}>⚠️ {error}</div>}{mensaje && <div role="status" style={{ background: "#ecfdf5", border: "1px solid #bbf7d0", color: "#166534", padding: "12px 16px", borderRadius: 8, margin: "18px 0" }}>✓ {mensaje}</div>}<form onSubmit={crear} style={{ background: "white", border: "1px solid #d8eee0", borderRadius: 10, padding: 20, margin: "22px 0", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(230px,1fr))", gap: 14, alignItems: "end" }}><label style={{ color: "#365b47", fontSize: 13 }}>Nombre<input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} required style={{ display: "block", width: "100%", padding: 9, marginTop: 5, border: "1px solid #b7d7c4", borderRadius: 7 }} /></label><label style={{ color: "#365b47", fontSize: 13 }}>Tipo<input value={form.tipo_evento} onChange={(e) => setForm({ ...form, tipo_evento: e.target.value })} required style={{ display: "block", width: "100%", padding: 9, marginTop: 5, border: "1px solid #b7d7c4", borderRadius: 7 }} /></label><label style={{ color: "#365b47", fontSize: 13 }}>Inicio<input type="date" value={form.fecha_inicio} onChange={(e) => setForm({ ...form, fecha_inicio: e.target.value, fecha_fin: form.fecha_fin || e.target.value })} required style={{ display: "block", width: "100%", padding: 9, marginTop: 5, border: "1px solid #b7d7c4", borderRadius: 7 }} /></label><label style={{ color: "#365b47", fontSize: 13 }}>Fin<input type="date" value={form.fecha_fin} onChange={(e) => setForm({ ...form, fecha_fin: e.target.value })} required style={{ display: "block", width: "100%", padding: 9, marginTop: 5, border: "1px solid #b7d7c4", borderRadius: 7 }} /></label><label style={{ color: "#365b47", fontSize: 13 }}>Hora inicial<input type="time" value={form.hora_inicio} onChange={(e) => setForm({ ...form, hora_inicio: e.target.value })} required style={{ display: "block", width: "100%", padding: 9, marginTop: 5, border: "1px solid #b7d7c4", borderRadius: 7 }} /></label><label style={{ color: "#365b47", fontSize: 13 }}>Hora final<input type="time" value={form.hora_fin} onChange={(e) => setForm({ ...form, hora_fin: e.target.value })} required style={{ display: "block", width: "100%", padding: 9, marginTop: 5, border: "1px solid #b7d7c4", borderRadius: 7 }} /></label><label style={{ color: "#365b47", fontSize: 13 }}>Códigos de cancha<input placeholder="Ej.: 1, 2" value={form.cod_canchas} onChange={(e) => setForm({ ...form, cod_canchas: e.target.value })} style={{ display: "block", width: "100%", padding: 9, marginTop: 5, border: "1px solid #b7d7c4", borderRadius: 7 }} /></label><button type="submit" style={{ background: "#198754", color: "white", border: 0, borderRadius: 7, padding: "10px 16px", fontWeight: 700 }}>Crear evento</button></form>{loading ? <div style={{ background: "white", padding: 24, borderRadius: 10, color: "#64748b" }}>Cargando eventos...</div> : <div style={{ background: "white", borderRadius: 10, overflowX: "auto", boxShadow: "0 1px 3px rgba(0,0,0,.06)" }}><table style={{ width: "100%", borderCollapse: "collapse" }}><thead><tr style={{ background: "#eaf6ee", textAlign: "left" }}><th style={{ padding: "13px 15px", color: "#14532d" }}>Evento</th><th style={{ padding: "13px 15px", color: "#14532d" }}>Nombre</th><th style={{ padding: "13px 15px", color: "#14532d" }}>Tipo</th><th style={{ padding: "13px 15px", color: "#14532d" }}>Inicio</th><th style={{ padding: "13px 15px", color: "#14532d" }}>Estado</th><th style={{ padding: "13px 15px", color: "#14532d" }}>Acción</th></tr></thead><tbody>{eventos.map((evento) => <tr key={evento.id_evento} style={{ borderTop: "1px solid #e2e8f0" }}><td style={{ padding: "13px 15px" }}>#{evento.id_evento}</td><td style={{ padding: "13px 15px" }}>{evento.nombre ?? "—"}</td><td style={{ padding: "13px 15px" }}>{evento.tipoEvento ?? "—"}</td><td style={{ padding: "13px 15px" }}>{evento.fechaInicio ?? "—"}</td><td style={{ padding: "13px 15px" }}>{evento.estado ?? "—"}</td><td style={{ padding: "13px 15px" }}><button onClick={() => eliminar(evento.id_evento)} style={{ background: "transparent", border: 0, color: "#b91c1c", cursor: "pointer", fontWeight: 600 }}>Eliminar</button></td></tr>)}{eventos.length === 0 && <tr><td colSpan={6} style={{ padding: 28, textAlign: "center", color: "#64748b" }}>No hay eventos registrados.</td></tr>}</tbody></table></div>}</div></main>;
}
