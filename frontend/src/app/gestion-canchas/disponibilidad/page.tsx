"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { CanchaApi, CanchasService, DisponibilidadService, HorarioApi } from "@/services/api";

const DIAS = [
  { valor: 1, nombre: "Lunes" },
  { valor: 2, nombre: "Martes" },
  { valor: 3, nombre: "Miércoles" },
  { valor: 4, nombre: "Jueves" },
  { valor: 5, nombre: "Viernes" },
  { valor: 6, nombre: "Sábado" },
  { valor: 7, nombre: "Domingo" },
];

interface Asignacion {
  clave: string;
  cancha: CanchaApi;
  horario: HorarioApi;
}

const nombreDia = (dia?: number | null) => DIAS.find((item) => item.valor === dia)?.nombre ?? "Todos los días";

export default function DisponibilidadPage() {
  const [canchas, setCanchas] = useState<CanchaApi[]>([]);
  const [asignaciones, setAsignaciones] = useState<Asignacion[]>([]);
  const [loading, setLoading] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [formData, setFormData] = useState({
    cod_cancha: "",
    dia_semana: "1",
    hora_inicio: "08:00",
    hora_fin: "22:00",
  });

  async function cargarDatos() {
    try {
      setLoading(true);
      setError("");
      const dataCanchas = await CanchasService.getAll<CanchaApi>();
      const grupos = await Promise.all(
        dataCanchas.map(async (cancha) => {
          const horarios = await DisponibilidadService.listar<HorarioApi>(cancha.cod_cancha);
          return horarios.map((horario) => ({
            clave: `${cancha.cod_cancha}-${horario.cod_horario}`,
            cancha,
            horario,
          }));
        }),
      );
      setCanchas(dataCanchas);
      setAsignaciones(grupos.flat());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error al conectar con el servidor.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void cargarDatos();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!formData.cod_cancha) {
      setError("Selecciona una cancha.");
      return;
    }
    if (formData.hora_inicio >= formData.hora_fin) {
      setError("La hora de inicio debe ser menor que la hora de fin.");
      return;
    }
    try {
      setGuardando(true);
      setError("");
      setMensaje("");
      await DisponibilidadService.crearFranja(Number(formData.cod_cancha), {
        diaSemana: Number(formData.dia_semana),
        horaInicio: formData.hora_inicio,
        horaFin: formData.hora_fin,
      });
      setMensaje(`Franja de ${nombreDia(Number(formData.dia_semana)).toLowerCase()} ${formData.hora_inicio}–${formData.hora_fin} agregada.`);
      setFormData((actual) => ({ ...actual, cod_cancha: "" }));
      await cargarDatos();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo crear la franja horaria.");
    } finally {
      setGuardando(false);
    }
  }

  async function handleEliminar(codCancha: number, codHorario: number) {
    if (!window.confirm("¿Deseas quitar esta franja de la cancha? Las reservas ya registradas no se eliminan.")) return;
    try {
      setError("");
      setMensaje("");
      await DisponibilidadService.quitar(codCancha, codHorario);
      setMensaje("Franja eliminada de la cancha.");
      await cargarDatos();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo quitar la franja.");
    }
  }

  const inputStyle = { width: "100%", padding: "9px 10px", borderRadius: 6, border: "1px solid #cbd5e1", background: "white" };

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#f8fafc" }}>
      <header style={{ backgroundColor: "#198754", color: "white", padding: "16px 32px", fontWeight: "bold" }}>
        Sistema de Reservas
      </header>

      <main style={{ padding: "32px", maxWidth: "1100px", margin: "0 auto" }}>
        <Link href="/gestion-canchas" style={{ color: "#146c43", textDecoration: "none" }}>
          ← Volver al inicio
        </Link>

        <h1 style={{ fontSize: "1.875rem", fontWeight: "bold", marginTop: "16px", color: "#173525" }}>
          Horarios de atención por cancha
        </h1>
        <p style={{ color: "#64748b", marginTop: 4 }}>
          Cada franja se repite todas las semanas en el día elegido. La disponibilidad de reservas se calcula a partir de estas franjas.
        </p>

        {error && <div role="alert" style={{ backgroundColor: "#fef2f2", color: "#991b1b", padding: "12px", borderRadius: "8px", margin: "16px 0", border: "1px solid #fecaca" }}>⚠️ {error}</div>}
        {mensaje && <div role="status" style={{ backgroundColor: "#ecfdf5", color: "#166534", padding: "12px", borderRadius: "8px", margin: "16px 0", border: "1px solid #bbf7d0" }}>✓ {mensaje}</div>}

        <form onSubmit={handleSubmit} style={{ backgroundColor: "white", padding: "20px", borderRadius: "8px", marginBottom: "24px", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: "12px", alignItems: "end", border: "1px solid #d8eee0" }}>
          <div>
            <label style={{ display: "block", fontSize: "0.85rem", marginBottom: "4px", color: "#365b47" }}>Cancha</label>
            <select value={formData.cod_cancha} onChange={(event) => setFormData({ ...formData, cod_cancha: event.target.value })} required style={inputStyle}>
              <option value="">Seleccione cancha...</option>
              {canchas.map((cancha) => (
                <option key={cancha.cod_cancha} value={cancha.cod_cancha}>{cancha.nombre || `Cancha #${cancha.cod_cancha}`}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ display: "block", fontSize: "0.85rem", marginBottom: "4px", color: "#365b47" }}>Día</label>
            <select value={formData.dia_semana} onChange={(event) => setFormData({ ...formData, dia_semana: event.target.value })} style={inputStyle}>
              {DIAS.map((dia) => <option key={dia.valor} value={dia.valor}>{dia.nombre}</option>)}
            </select>
          </div>
          <div>
            <label style={{ display: "block", fontSize: "0.85rem", marginBottom: "4px", color: "#365b47" }}>Hora de inicio</label>
            <input type="time" step={3600} value={formData.hora_inicio} onChange={(event) => setFormData({ ...formData, hora_inicio: event.target.value })} required style={inputStyle} />
          </div>
          <div>
            <label style={{ display: "block", fontSize: "0.85rem", marginBottom: "4px", color: "#365b47" }}>Hora de fin</label>
            <input type="time" step={3600} value={formData.hora_fin} onChange={(event) => setFormData({ ...formData, hora_fin: event.target.value })} required style={inputStyle} />
          </div>
          <button type="submit" disabled={guardando} style={{ backgroundColor: guardando ? "#6b9d80" : "#198754", color: "white", border: "none", padding: "10px 16px", borderRadius: "6px", fontWeight: "bold", cursor: guardando ? "wait" : "pointer" }}>
            {guardando ? "Guardando…" : "Agregar franja"}
          </button>
        </form>

        {loading ? (
          <div style={{ background: "white", padding: 22, borderRadius: 8, color: "#64748b" }}>Cargando horarios...</div>
        ) : (
          <div style={{ overflowX: "auto", background: "white", borderRadius: 8, border: "1px solid #e2e8f0" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ backgroundColor: "#f1f5f9", borderBottom: "1px solid #e2e8f0", textAlign: "left" }}>
                  <th style={{ padding: "12px" }}>Cancha</th>
                  <th style={{ padding: "12px" }}>Día</th>
                  <th style={{ padding: "12px" }}>Inicio</th>
                  <th style={{ padding: "12px" }}>Fin</th>
                  <th style={{ padding: "12px" }}>Estado</th>
                  <th style={{ padding: "12px", textAlign: "right" }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {asignaciones.map((asignacion) => (
                  <tr key={asignacion.clave} style={{ borderBottom: "1px solid #f1f5f9" }}>
                    <td style={{ padding: "12px" }}>{asignacion.cancha.nombre || `Cancha #${asignacion.cancha.cod_cancha}`}</td>
                    <td style={{ padding: "12px" }}>{nombreDia(asignacion.horario.diaSemana)}</td>
                    <td style={{ padding: "12px" }}>{asignacion.horario.hora_inicio?.slice(0, 5) || "—"}</td>
                    <td style={{ padding: "12px" }}>{asignacion.horario.hora_fin?.slice(0, 5) || "—"}</td>
                    <td style={{ padding: "12px" }}>{asignacion.horario.activo === false ? "Inactivo" : "Activo"}</td>
                    <td style={{ padding: "12px", textAlign: "right" }}>
                      <button type="button" onClick={() => void handleEliminar(asignacion.cancha.cod_cancha, asignacion.horario.cod_horario)} style={{ color: "#dc2626", border: "none", background: "none", cursor: "pointer", fontWeight: 600 }}>
                        Quitar
                      </button>
                    </td>
                  </tr>
                ))}
                {asignaciones.length === 0 && (
                  <tr><td colSpan={6} style={{ padding: "28px", textAlign: "center", color: "#64748b" }}>No hay franjas configuradas. Agrega la primera para habilitar reservas.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
