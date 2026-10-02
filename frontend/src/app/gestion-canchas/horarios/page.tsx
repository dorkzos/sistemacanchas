"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { HorariosService } from "@/services/api";

interface Horario {
  cod_horario: number;
  hora_inicio: string;
  hora_fin: string;
}

export default function HorariosPage() {
  const [horarios, setHorarios] = useState<Horario[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mostrarModal, setMostrarModal] = useState(false);
  const [horarioEditando, setHorarioEditando] = useState<Horario | null>(null);

  const [formData, setFormData] = useState({
    hora_inicio: "",
    hora_fin: "",
  });

  const cargarHorarios = async () => {
    try {
      setLoading(true);
      const data = await HorariosService.getAll<Horario>();
      setHorarios(data);
      setError("");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error desconocido");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarHorarios();
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const abrirModalCrear = () => {
    setHorarioEditando(null);
    setFormData({
      hora_inicio: "",
      hora_fin: "",
    });
    setMostrarModal(true);
  };

  const abrirModalEditar = (horario: Horario) => {
    setHorarioEditando(horario);
    setFormData({
      hora_inicio: horario.hora_inicio,
      hora_fin: horario.hora_fin,
    });
    setMostrarModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      if (horarioEditando) await HorariosService.update(horarioEditando.cod_horario, formData);
      else await HorariosService.create(formData);

      setMostrarModal(false);
      cargarHorarios();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Error al procesar la solicitud");
    }
  };

  const handleEliminar = async (id: number) => {
    if (!confirm("¿Deseas eliminar este horario?")) return;

    try {
      await HorariosService.delete(id);
      cargarHorarios();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Error al eliminar el horario");
    }
  };

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#f8fafc" }}>
      {/* Barra superior de navegación */}
      <header
        style={{
          backgroundColor: "#198754",
          color: "white",
          padding: "16px 32px",
          fontWeight: "bold",
          fontSize: "1.25rem",
        }}
      >
        Sistema de Reservas
      </header>

      <main style={{ padding: "32px", maxWidth: "1100px", margin: "0 auto" }}>
        {/* Enlace de regreso */}
        <div style={{ marginBottom: "24px" }}>
          <Link
            href="/gestion-canchas"
            style={{
              color: "#146c43",
              textDecoration: "none",
              fontSize: "0.95rem",
              fontWeight: 500,
            }}
          >
            ← Volver al inicio
          </Link>
        </div>

        {/* Encabezado del módulo */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "24px",
          }}
        >
          <div>
            <h1
              style={{
                fontSize: "1.875rem",
                fontWeight: "bold",
                color: "#1e293b",
                margin: 0,
              }}
            >
              Gestión de Horarios
            </h1>
            <p style={{ color: "#64748b", marginTop: "4px", margin: 0 }}>
              Configura los rangos de horarios disponibles para la atención
            </p>
          </div>

          <button
            onClick={abrirModalCrear}
            style={{
              backgroundColor: "#198754",
              color: "white",
              border: "none",
              padding: "10px 18px",
              borderRadius: "8px",
              fontWeight: 600,
              cursor: "pointer",
              boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
            }}
          >
            + Nuevo Horario
          </button>
        </div>

        {/* Mensaje de error */}
        {error && (
          <div
            style={{
              backgroundColor: "#fef2f2",
              color: "#991b1b",
              padding: "12px 16px",
              borderRadius: "8px",
              border: "1px solid #fecaca",
              marginBottom: "20px",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            ⚠️ <span>{error}</span>
          </div>
        )}

        {/* Tabla o estado de carga */}
        {loading ? (
          <div style={{ textAlign: "center", padding: "48px", color: "#64748b" }}>
            Cargando horarios...
          </div>
        ) : (
          <div
            style={{
              backgroundColor: "white",
              borderRadius: "12px",
              border: "1px solid #e2e8f0",
              boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
              overflow: "hidden",
            }}
          >
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                textAlign: "left",
                fontSize: "0.9rem",
              }}
            >
              <thead>
                <tr
                  style={{
                    backgroundColor: "#f8fafc",
                    borderBottom: "1px solid #e2e8f0",
                    color: "#475569",
                    textTransform: "uppercase",
                    fontSize: "0.75rem",
                    letterSpacing: "0.05em",
                  }}
                >
                  <th style={{ padding: "12px 16px" }}>Código</th>
                  <th style={{ padding: "12px 16px" }}>Hora Inicio</th>
                  <th style={{ padding: "12px 16px" }}>Hora Fin</th>
                  <th style={{ padding: "12px 16px", textAlign: "right" }}>
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {horarios.map((h) => (
                  <tr
                    key={h.cod_horario}
                    style={{ borderBottom: "1px solid #f1f5f9" }}
                  >
                    <td style={{ padding: "14px 16px", fontWeight: "bold" }}>
                      #{h.cod_horario}
                    </td>
                    <td style={{ padding: "14px 16px", fontWeight: 600 }}>
                      {h.hora_inicio}
                    </td>
                    <td style={{ padding: "14px 16px", fontWeight: 600 }}>
                      {h.hora_fin}
                    </td>
                    <td style={{ padding: "14px 16px", textAlign: "right" }}>
                      <button
                        onClick={() => abrirModalEditar(h)}
                        style={{
                          marginRight: "8px",
                          background: "none",
                          border: "none",
                          color: "#146c43",
                          cursor: "pointer",
                          fontWeight: 500,
                        }}
                      >
                        Editar
                      </button>
                      <button
                        onClick={() => handleEliminar(h.cod_horario)}
                        style={{
                          background: "none",
                          border: "none",
                          color: "#dc2626",
                          cursor: "pointer",
                          fontWeight: 500,
                        }}
                      >
                        Eliminar
                      </button>
                    </td>
                  </tr>
                ))}
                {horarios.length === 0 && (
                  <tr>
                    <td
                      colSpan={4}
                      style={{
                        textAlign: "center",
                        padding: "32px",
                        color: "#64748b",
                      }}
                    >
                      No hay horarios registrados actualmente.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {/* Modal para Crear / Editar */}
      {mostrarModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(0,0,0,0.4)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 50,
          }}
        >
          <div
            style={{
              backgroundColor: "white",
              padding: "24px",
              borderRadius: "12px",
              width: "100%",
              maxWidth: "420px",
              boxShadow: "0 10px 15px -3px rgba(0,0,0,0.1)",
            }}
          >
            <h2 style={{ marginTop: 0, fontSize: "1.25rem", color: "#0f172a" }}>
              {horarioEditando ? "Editar Horario" : "Nuevo Horario"}
            </h2>

            <form
              onSubmit={handleSubmit}
              style={{ display: "flex", flexDirection: "column", gap: "12px" }}
            >
              <div>
                <label style={{ fontSize: "0.85rem", color: "#475569", display: "block", marginBottom: "4px" }}>
                  Hora Inicio
                </label>
                <input
                  type="time"
                  name="hora_inicio"
                  value={formData.hora_inicio}
                  onChange={handleChange}
                  required
                  style={{ width: "100%", padding: "8px 12px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
                />
              </div>

              <div>
                <label style={{ fontSize: "0.85rem", color: "#475569", display: "block", marginBottom: "4px" }}>
                  Hora Fin
                </label>
                <input
                  type="time"
                  name="hora_fin"
                  value={formData.hora_fin}
                  onChange={handleChange}
                  required
                  style={{ width: "100%", padding: "8px 12px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
                />
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "8px",
                  marginTop: "12px",
                }}
              >
                <button
                  type="button"
                  onClick={() => setMostrarModal(false)}
                  style={{
                    padding: "8px 16px",
                    borderRadius: "6px",
                    border: "1px solid #cbd5e1",
                    backgroundColor: "white",
                    cursor: "pointer",
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  style={{
                    padding: "8px 16px",
                    borderRadius: "6px",
                    border: "none",
                    backgroundColor: "#198754",
                    color: "white",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
