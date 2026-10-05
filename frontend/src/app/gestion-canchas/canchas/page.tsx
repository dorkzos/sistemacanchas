"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CanchasService } from "@/services/api";

interface Cancha {
  cod_cancha: number;
  nombre: string;
  tipo: string;
  superficie: string;
  precio_hora: number;
  cubierta: string;
  estado: string;
}

export default function CanchasPage() {
  const [canchas, setCanchas] = useState<Cancha[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("");
  const [mostrarModal, setMostrarModal] = useState(false);
  const [canchaEditando, setCanchaEditando] = useState<Cancha | null>(null);

  const [formData, setFormData] = useState({
    nombre: "",
    tipo: "",
    superficie: "",
    precio_hora: "",
    cubierta: "NO",
    estado: "disponible",
  });
  const tiposCancha = Array.from(
    new Set(canchas.map((cancha) => cancha.tipo).filter(Boolean)),
  ).sort();
  const canchasFiltradas = filtroTipo
    ? canchas.filter((cancha) => cancha.tipo === filtroTipo)
    : canchas;

  const cargarCanchas = async () => {
    try {
      setLoading(true);
      const data = await CanchasService.getAll<Cancha>();
      setCanchas(data);
      setError("");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error desconocido");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarCanchas();
  }, []);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const abrirModalCrear = () => {
    setCanchaEditando(null);
    setFormData({
      nombre: "",
      tipo: "",
      superficie: "",
      precio_hora: "",
      cubierta: "NO",
      estado: "disponible",
    });
    setMostrarModal(true);
  };

  const abrirModalEditar = (cancha: Cancha) => {
    setCanchaEditando(cancha);
    setFormData({
      nombre: cancha.nombre ?? '',
      tipo: cancha.tipo ?? '',
      superficie: cancha.superficie ?? '',
      precio_hora: cancha.precio_hora?.toString() ?? '',
      cubierta: cancha.cubierta ?? 'NO',
      estado: cancha.estado ?? 'disponible',
    });
    setMostrarModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      if (canchaEditando) {
        await CanchasService.update(canchaEditando.cod_cancha, formData);
        if (formData.estado !== canchaEditando.estado) {
          await CanchasService.updateEstado(canchaEditando.cod_cancha, formData.estado);
        }
      } else {
        await CanchasService.create(formData);
      }

      setMostrarModal(false);
      cargarCanchas();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Error al procesar la solicitud");
    }
  };

  const handleEliminar = async (id: number) => {
    if (!confirm("¿Deseas eliminar esta cancha?")) return;

    try {
      await CanchasService.delete(id);
      cargarCanchas();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Error al eliminar la cancha");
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
              Gestión de Canchas
            </h1>
            <p style={{ color: "#64748b", marginTop: "4px", margin: 0 }}>
              Administra el catálogo de canchas deportivas registradas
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
            + Nueva Cancha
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

        <label style={{ display: "inline-grid", gap: 6, marginBottom: 16, color: "#365b47", fontSize: 14 }}>
          Filtrar por tipo de cancha
          <select
            value={filtroTipo}
            onChange={(event) => setFiltroTipo(event.target.value)}
            style={{ minWidth: 220, padding: "9px 12px", border: "1px solid #b7d7c4", borderRadius: 7, background: "white" }}
          >
            <option value="">Todos los tipos</option>
            {tiposCancha.map((tipo) => <option key={tipo} value={tipo}>{tipo}</option>)}
          </select>
        </label>

        {/* Tabla o estado de carga */}
        {loading ? (
          <div style={{ textAlign: "center", padding: "48px", color: "#64748b" }}>
            Cargando canchas...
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
                  <th style={{ padding: "12px 16px" }}>Nombre</th>
                  <th style={{ padding: "12px 16px" }}>Tipo</th>
                  <th style={{ padding: "12px 16px" }}>Superficie</th>
                  <th style={{ padding: "12px 16px" }}>Cubierta</th>
                  <th style={{ padding: "12px 16px" }}>Precio / Hora</th>
                  <th style={{ padding: "12px 16px" }}>Estado</th>
                  <th style={{ padding: "12px 16px", textAlign: "right" }}>
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {canchasFiltradas.map((c) => (
                  <tr
                    key={c.cod_cancha}
                    style={{ borderBottom: "1px solid #f1f5f9" }}
                  >
                    <td style={{ padding: "14px 16px", fontWeight: "bold" }}>
                      #{c.cod_cancha}
                    </td>
                    <td style={{ padding: "14px 16px", fontWeight: 600 }}>
                      {c.nombre || '—'}
                    </td>
                    <td style={{ padding: "14px 16px" }}>{c.tipo || '—'}</td>
                    <td style={{ padding: "14px 16px" }}>{c.superficie || '—'}</td>
                    <td style={{ padding: "14px 16px" }}>{c.cubierta || '—'}</td>
                    <td
                      style={{
                        padding: "14px 16px",
                        color: "#166534",
                        fontWeight: 600,
                      }}
                    >
                      Bs. {Number.isFinite(Number(c.precio_hora)) ? Number(c.precio_hora).toFixed(2) : '0.00'}
                    </td>
                    <td style={{ padding: "14px 16px" }}>
                      <span
                        style={{
                          padding: "4px 10px",
                          borderRadius: "9999px",
                          fontSize: "0.75rem",
                          fontWeight: 600,
                          backgroundColor:
                            c.estado === "disponible"
                              ? "#dcfce7"
                              : c.estado === "mantenimiento"
                              ? "#fef9c3"
                              : "#fee2e2",
                          color:
                            c.estado === "disponible"
                              ? "#166534"
                              : c.estado === "mantenimiento"
                              ? "#854d0e"
                              : "#991b1b",
                        }}
                      >
                        {c.estado || '—'}
                      </span>
                    </td>
                    <td style={{ padding: "14px 16px", textAlign: "right" }}>
                      <button
                        onClick={() => abrirModalEditar(c)}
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
                        onClick={() => handleEliminar(c.cod_cancha)}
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
                {canchasFiltradas.length === 0 && (
                  <tr>
                    <td
                        colSpan={8}
                      style={{
                        textAlign: "center",
                        padding: "32px",
                        color: "#64748b",
                      }}
                    >
                      {filtroTipo ? "No hay canchas de ese tipo." : "No hay canchas registradas actualmente."}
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
              {canchaEditando ? "Editar Cancha" : "Nueva Cancha"}
            </h2>

            <form
              onSubmit={handleSubmit}
              style={{ display: "flex", flexDirection: "column", gap: "12px" }}
            >
              <input
                type="text"
                name="nombre"
                placeholder="Nombre"
                value={formData.nombre}
                onChange={handleChange}
                required
                style={{ padding: "8px 12px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
              />
              <input
                type="text"
                name="tipo"
                placeholder="Tipo (Césped, Sintética...)"
                value={formData.tipo}
                onChange={handleChange}
                required
                style={{ padding: "8px 12px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
              />
              <input
                type="text"
                name="superficie"
                placeholder="Superficie (césped, sintética...)"
                value={formData.superficie}
                onChange={handleChange}
                required
                style={{ padding: "8px 12px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
              />
              <select
                name="cubierta"
                value={formData.cubierta}
                onChange={handleChange}
                style={{ padding: "8px 12px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
              >
                <option value="NO">Sin cubierta</option>
                <option value="SI">Con cubierta</option>
              </select>
              <input
                type="number"
                name="precio_hora"
                placeholder="Precio / Hora"
                value={formData.precio_hora}
                onChange={handleChange}
                required
                style={{ padding: "8px 12px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
              />
              <select
                name="estado"
                value={formData.estado}
                onChange={handleChange}
                style={{ padding: "8px 12px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
              >
                <option value="disponible">Disponible</option>
                <option value="mantenimiento">Mantenimiento</option>
                <option value="inactiva">Inactiva</option>
              </select>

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
