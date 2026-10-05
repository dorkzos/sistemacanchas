"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CanchasService, DisponibilidadService, HorariosService } from "@/services/api";

interface Cancha {
  cod_cancha: number;
  nombre: string;
}

interface Horario {
  cod_horario: number;
  hora_inicio: string;
  hora_fin: string;
}

interface Disponibilidad {
  clave: string;
  cod_cancha: number;
  cod_horario: number;
  cancha: Cancha;
  horario: Horario;
}

export default function DisponibilidadPage() {
  const [canchas, setCanchas] = useState<Cancha[]>([]);
  const [horarios, setHorarios] = useState<Horario[]>([]);
  const [disponibilidades, setDisponibilidades] = useState<Disponibilidad[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [formData, setFormData] = useState({
    cod_cancha: "",
    cod_horario: "",
  });

  const cargarDatos = async () => {
    try {
      setLoading(true);
      setError("");

      const [dataCanchas, dataHorarios] = await Promise.all([
        CanchasService.getAll<Cancha>(),
        HorariosService.getAll<Horario>(),
      ]);
      const grupos = await Promise.all(
        dataCanchas.map(async (cancha) => {
          const horariosAsignados = await DisponibilidadService.listar<Horario>(cancha.cod_cancha);
          return horariosAsignados.map((horario) => ({
            clave: `${cancha.cod_cancha}-${horario.cod_horario}`,
            cod_cancha: cancha.cod_cancha,
            cod_horario: horario.cod_horario,
            cancha,
            horario,
          }));
        }),
      );
      setCanchas(dataCanchas);
      setHorarios(dataHorarios);
      setDisponibilidades(grupos.flat());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error al conectar con el servidor.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarDatos();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await DisponibilidadService.asignar(Number(formData.cod_cancha), Number(formData.cod_horario));

      setFormData({ cod_cancha: "", cod_horario: "" });
      cargarDatos();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "No se pudo asignar la disponibilidad.");
    }
  };

  const handleEliminar = async (codCancha: number, codHorario: number) => {
    if (!confirm("¿Deseas eliminar este registro de disponibilidad?")) return;
    try {
      await DisponibilidadService.quitar(codCancha, codHorario);
      cargarDatos();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "No se pudo quitar la disponibilidad.");
    }
  };

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#f8fafc" }}>
      <header style={{ backgroundColor: "#198754", color: "white", padding: "16px 32px", fontWeight: "bold" }}>
        Sistema de Reservas
      </header>

      <main style={{ padding: "32px", maxWidth: "1100px", margin: "0 auto" }}>
        <Link href="/gestion-canchas" style={{ color: "#146c43", textDecoration: "none" }}>
          ← Volver al inicio
        </Link>

        <h1 style={{ fontSize: "1.875rem", fontWeight: "bold", marginTop: "16px" }}>
          Gestión de Disponibilidad
        </h1>

        {error && (
          <div style={{ backgroundColor: "#fef2f2", color: "#991b1b", padding: "12px", borderRadius: "8px", margin: "16px 0" }}>
            ⚠️ {error}
          </div>
        )}

        {/* Formulario de Asignación */}
        <form onSubmit={handleSubmit} style={{ backgroundColor: "white", padding: "20px", borderRadius: "8px", marginBottom: "24px", display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: "12px", alignItems: "end" }}>
          <div>
            <label style={{ display: "block", fontSize: "0.85rem", marginBottom: "4px" }}>Cancha</label>
            <select
              value={formData.cod_cancha}
              onChange={(e) => setFormData({ ...formData, cod_cancha: e.target.value })}
              required
              style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
            >
              <option value="">Seleccione cancha...</option>
              {canchas.map((c) => (
                <option key={c.cod_cancha} value={c.cod_cancha}>{c.nombre || `Cancha #${c.cod_cancha}`}</option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "0.85rem", marginBottom: "4px" }}>Horario</label>
            <select
              value={formData.cod_horario}
              onChange={(e) => setFormData({ ...formData, cod_horario: e.target.value })}
              required
              style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
            >
              <option value="">Seleccione horario...</option>
              {horarios.map((h) => (
                <option key={h.cod_horario} value={h.cod_horario}>{h.hora_inicio ?? '—'} - {h.hora_fin ?? '—'}</option>
              ))}
            </select>
          </div>

          <button type="submit" style={{ backgroundColor: "#198754", color: "white", border: "none", padding: "10px 16px", borderRadius: "6px", fontWeight: "bold", cursor: "pointer" }}>
            Asignar
          </button>
        </form>

        {/* Tabla de Resultados */}
        {loading ? (
          <div>Cargando disponibilidades...</div>
        ) : (
          <table style={{ width: "100%", backgroundColor: "white", borderRadius: "8px", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ backgroundColor: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
                <th style={{ padding: "12px" }}>Relación</th>
                <th style={{ padding: "12px" }}>Cancha</th>
                <th style={{ padding: "12px" }}>Horario</th>
                <th style={{ padding: "12px", textAlign: "right" }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {disponibilidades.map((d) => (
                <tr key={d.clave} style={{ borderBottom: "1px solid #f1f5f9" }}>
                  <td style={{ padding: "12px" }}>#{d.cod_cancha} / #{d.cod_horario}</td>
                  <td style={{ padding: "12px" }}>{d.cancha?.nombre || "N/A"}</td>
                  <td style={{ padding: "12px" }}>{d.horario ? `${d.horario.hora_inicio ?? '—'} - ${d.horario.hora_fin ?? '—'}` : "N/A"}</td>
                  <td style={{ padding: "12px", textAlign: "right" }}>
                    <button onClick={() => handleEliminar(d.cod_cancha, d.cod_horario)} style={{ color: "#dc2626", border: "none", background: "none", cursor: "pointer" }}>
                      Eliminar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </main>
    </div>
  );
}
