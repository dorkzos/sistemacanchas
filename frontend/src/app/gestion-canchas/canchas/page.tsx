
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

type EstadoCancha = "disponible" | "mantenimiento" | "inactiva";

const ESTADOS: EstadoCancha[] = [
  "disponible",
  "mantenimiento",
  "inactiva",
];

const FORM_VACIO = {
  nombre: "",
  tipo: "",
  superficie: "",
  precio_hora: "",
  cubierta: "NO",
  estado: "disponible",
};

const estiloCampo: React.CSSProperties = {
  padding: "10px 14px",
  border: "1px solid #b7d7c4",
  borderRadius: 8,
  background: "white",
  fontSize: 14,
  color: "#1e293b",
};

const estiloInput: React.CSSProperties = {
  padding: "9px 12px",
  borderRadius: 6,
  border: "1px solid #cbd5e1",
  fontSize: 14,
  width: "100%",
  boxSizing: "border-box",
};

const estiloEtiqueta: React.CSSProperties = {
  display: "grid",
  gap: 4,
  fontSize: 13,
  color: "#475569",
};

function colorEstado(estado: string) {
  if (estado === "disponible") {
    return { bg: "#dcfce7", fg: "#166534" };
  }

  if (estado === "mantenimiento") {
    return { bg: "#fef9c3", fg: "#854d0e" };
  }

  return { bg: "#fee2e2", fg: "#991b1b" };
}

function nombreEstado(estado: string) {
  if (estado === "disponible") return "Disponible";
  if (estado === "mantenimiento") return "Mantenimiento";
  if (estado === "inactiva") return "Inactiva";
  return estado || "Sin estado";
}

export default function CanchasPage() {
  const [canchas, setCanchas] = useState<Cancha[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("");
  const [mostrarModal, setMostrarModal] = useState(false);
  const [canchaEditando, setCanchaEditando] =
    useState<Cancha | null>(null);
  const [formData, setFormData] = useState(FORM_VACIO);
  const [actualizandoEstado, setActualizandoEstado] =
    useState<number | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [eliminando, setEliminando] = useState<number | null>(null);
  const [mensaje, setMensaje] = useState("");

  const tiposCancha = Array.from(
    new Set(canchas.map((cancha) => cancha.tipo).filter(Boolean)),
  ).sort();

  const textoBusqueda = busqueda.trim().toLowerCase();

  const canchasFiltradas = canchas.filter((cancha) => {
    const coincideTipo =
      !filtroTipo || cancha.tipo === filtroTipo;

    const coincideEstado =
      !filtroEstado || cancha.estado === filtroEstado;

    const coincideTexto =
      !textoBusqueda ||
      [
        cancha.nombre,
        cancha.tipo,
        cancha.superficie,
        String(cancha.cod_cancha),
      ]
        .join(" ")
        .toLowerCase()
        .includes(textoBusqueda);

    return coincideTipo && coincideEstado && coincideTexto;
  });

  const hayFiltros = Boolean(
    busqueda || filtroTipo || filtroEstado,
  );

  const limpiarFiltros = () => {
    setBusqueda("");
    setFiltroTipo("");
    setFiltroEstado("");
  };

  const cargarCanchas = async () => {
    try {
      setLoading(true);

      const data = await CanchasService.getAll<Cancha>();

      setCanchas(data);
      setError("");
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudieron cargar las canchas.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarCanchas();
  }, []);

  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement
    >,
  ) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const abrirModalCrear = () => {
    setCanchaEditando(null);
    setFormData({ ...FORM_VACIO });
    setError("");
    setMensaje("");
    setMostrarModal(true);
  };

  const abrirModalEditar = (cancha: Cancha) => {
    setCanchaEditando(cancha);

    setFormData({
      nombre: cancha.nombre ?? "",
      tipo: cancha.tipo ?? "",
      superficie: cancha.superficie ?? "",
      precio_hora: String(cancha.precio_hora ?? ""),
      cubierta: cancha.cubierta ?? "NO",
      estado: cancha.estado ?? "disponible",
    });

    setError("");
    setMensaje("");
    setMostrarModal(true);
  };

  const handleSubmit = async (
    e: React.FormEvent<HTMLFormElement>,
  ) => {
    e.preventDefault();

    if (guardando) return;

    try {
      setGuardando(true);
      setError("");
      setMensaje("");

      if (canchaEditando) {
        await CanchasService.update(
          canchaEditando.cod_cancha,
          formData,
        );

        if (formData.estado !== canchaEditando.estado) {
          await CanchasService.updateEstado(
            canchaEditando.cod_cancha,
            formData.estado,
          );
        }

        setMensaje("Cancha actualizada correctamente.");
      } else {
        await CanchasService.create(formData);
        setMensaje("Cancha registrada correctamente.");
      }

      setMostrarModal(false);
      await cargarCanchas();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Error al guardar la cancha.",
      );
    } finally {
      setGuardando(false);
    }
  };

  const handleCambiarEstado = async (
    cancha: Cancha,
    nuevoEstado: EstadoCancha,
  ) => {
    if (
      cancha.estado === nuevoEstado ||
      actualizandoEstado !== null
    ) {
      return;
    }

    try {
      setActualizandoEstado(cancha.cod_cancha);
      setError("");
      setMensaje("");

      await CanchasService.updateEstado(
        cancha.cod_cancha,
        nuevoEstado,
      );

      setCanchas((prev) =>
        prev.map((c) =>
          c.cod_cancha === cancha.cod_cancha
            ? { ...c, estado: nuevoEstado }
            : c,
        ),
      );

      setMensaje(
        `Estado de "${cancha.nombre}" cambiado a ${nombreEstado(nuevoEstado)}.`,
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : `No se pudo cambiar el estado de "${cancha.nombre}".`,
      );

      console.error("Error al actualizar el estado:", err);
    } finally {
      setActualizandoEstado(null);
    }
  };

  const handleEliminar = async (cancha: Cancha) => {
    if (eliminando !== null) return;

    const confirmado = window.confirm(
      `¿Deseas eliminar "${cancha.nombre}"? Esta acción no se puede deshacer.`,
    );

    if (!confirmado) return;

    try {
      setEliminando(cancha.cod_cancha);
      setError("");
      setMensaje("");

      await CanchasService.delete(cancha.cod_cancha);

      setCanchas((prev) =>
        prev.filter(
          (c) => c.cod_cancha !== cancha.cod_cancha,
        ),
      );

      setMensaje("Cancha eliminada correctamente.");
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Error al eliminar la cancha.",
      );
    } finally {
      setEliminando(null);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "#f8fafc",
      }}
    >
      <style>{`
        .canchas-fila:hover {
          background-color: #f6fbf8;
        }

        .canchas-btn-editar:hover {
          background-color: #dcfce7 !important;
        }

        .canchas-btn-eliminar:hover {
          background-color: #fee2e2 !important;
        }

        .canchas-campo:focus {
          outline: 2px solid #198754;
          outline-offset: 1px;
        }

        .canchas-tabla-wrap {
          overflow-x: auto;
        }

        .canchas-estado {
          transition: box-shadow 0.15s ease;
        }

        .canchas-estado:hover:not(:disabled) {
          box-shadow: 0 0 0 2px rgba(25, 135, 84, 0.18);
        }

        .canchas-estado:focus-visible {
          outline: 2px solid #198754;
          outline-offset: 2px;
        }
      `}</style>

      <header
        style={{
          backgroundColor: "#198754",
          color: "white",
          padding: "16px 32px",
          fontWeight: "bold",
          fontSize: "1.25rem",
          boxShadow: "0 1px 3px rgba(0,0,0,0.12)",
        }}
      >
        Sistema de Reservas
      </header>

      <main
        style={{
          padding: "32px",
          maxWidth: "1100px",
          margin: "0 auto",
        }}
      >
        <div style={{ marginBottom: 24 }}>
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

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 16,
            marginBottom: 24,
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

            <p
              style={{
                color: "#64748b",
                margin: "4px 0 0",
              }}
            >
              Administra el catálogo de canchas deportivas registradas
            </p>
          </div>

          <button
            type="button"
            onClick={abrirModalCrear}
            style={{
              backgroundColor: "#198754",
              color: "white",
              border: "none",
              padding: "10px 18px",
              borderRadius: 8,
              fontWeight: 600,
              cursor: "pointer",
              boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
            }}
          >
            + Nueva Cancha
          </button>
        </div>

        {error && (
          <div
            role="alert"
            style={{
              backgroundColor: "#fef2f2",
              color: "#991b1b",
              padding: "12px 16px",
              borderRadius: 8,
              border: "1px solid #fecaca",
              marginBottom: 16,
            }}
          >
            ⚠️ {error}
          </div>
        )}

        {mensaje && (
          <div
            role="status"
            style={{
              backgroundColor: "#f0fdf4",
              color: "#166534",
              padding: "12px 16px",
              borderRadius: 8,
              border: "1px solid #bbf7d0",
              marginBottom: 16,
            }}
          >
            ✓ {mensaje}
            <button
              type="button"
              onClick={() => setMensaje("")}
              aria-label="Cerrar mensaje"
              style={{
                float: "right",
                border: 0,
                background: "transparent",
                color: "inherit",
                cursor: "pointer",
              }}
            >
              ✕
            </button>
          </div>
        )}

        {/* Buscador y filtros: se conservan */}
        <div
          style={{
            display: "flex",
            gap: 12,
            flexWrap: "wrap",
            marginBottom: 8,
          }}
        >
          <input
            type="search"
            className="canchas-campo"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, tipo, superficie o código"
            aria-label="Buscar canchas"
            style={{
              ...estiloCampo,
              flex: "1 1 280px",
            }}
          />

          <select
            className="canchas-campo"
            value={filtroTipo}
            onChange={(e) => setFiltroTipo(e.target.value)}
            aria-label="Filtrar por tipo de cancha"
            style={{
              ...estiloCampo,
              minWidth: 180,
            }}
          >
            <option value="">Todos los tipos</option>

            {tiposCancha.map((tipo) => (
              <option key={tipo} value={tipo}>
                {tipo}
              </option>
            ))}
          </select>

          <select
            className="canchas-campo"
            value={filtroEstado}
            onChange={(e) => setFiltroEstado(e.target.value)}
            aria-label="Filtrar por estado"
            style={{
              ...estiloCampo,
              minWidth: 180,
            }}
          >
            <option value="">Todos los estados</option>
            <option value="disponible">Disponible</option>
            <option value="mantenimiento">Mantenimiento</option>
            <option value="inactiva">Inactiva</option>
          </select>
        </div>

        {!loading && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              color: "#64748b",
              fontSize: "0.85rem",
              marginBottom: 12,
              marginTop: 8,
            }}
          >
            <span>
              Mostrando {canchasFiltradas.length} de {canchas.length} canchas
            </span>

            {hayFiltros && (
              <button
                type="button"
                onClick={limpiarFiltros}
                style={{
                  background: "none",
                  border: "none",
                  color: "#146c43",
                  cursor: "pointer",
                  fontWeight: 600,
                  fontSize: "0.85rem",
                  padding: 0,
                  textDecoration: "underline",
                }}
              >
                Limpiar filtros
              </button>
            )}
          </div>
        )}

        {loading ? (
          <div
            style={{
              textAlign: "center",
              padding: 48,
              color: "#64748b",
            }}
          >
            Cargando canchas...
          </div>
        ) : (
          <div
            className="canchas-tabla-wrap"
            style={{
              backgroundColor: "white",
              borderRadius: 12,
              border: "1px solid #e2e8f0",
              boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
            }}
          >
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                textAlign: "left",
                fontSize: "0.9rem",
                minWidth: 760,
              }}
            >
              <thead>
                <tr
                  style={{
                    backgroundColor: "#f0fdf4",
                    borderBottom: "1px solid #d1e7dd",
                    color: "#146c43",
                    fontSize: "0.85rem",
                  }}
                >
                  <th style={{ padding: "12px 16px" }}>Nombre</th>
                  <th style={{ padding: "12px 16px" }}>Tipo</th>
                  <th style={{ padding: "12px 16px" }}>Superficie</th>
                  <th style={{ padding: "12px 16px" }}>Cubierta</th>
                  <th style={{ padding: "12px 16px" }}>Precio / hora</th>
                  <th style={{ padding: "12px 16px" }}>Estado</th>
                  <th
                    style={{
                      padding: "12px 16px",
                      textAlign: "right",
                    }}
                  >
                    Acciones
                  </th>
                </tr>
              </thead>

              <tbody>
                {canchasFiltradas.map((c) => {
                  const col = colorEstado(c.estado);
                  const actualizando =
                    actualizandoEstado === c.cod_cancha;

                  return (
                    <tr
                      key={c.cod_cancha}
                      className="canchas-fila"
                      style={{
                        borderBottom: "1px solid #f1f5f9",
                      }}
                    >
                      <td style={{ padding: "14px 16px" }}>
                        <div
                          style={{
                            fontWeight: 600,
                            color: "#1e293b",
                          }}
                        >
                          {c.nombre || "—"}
                        </div>

                        <div
                          style={{
                            fontSize: "0.75rem",
                            color: "#94a3b8",
                          }}
                        >
                          Código #{c.cod_cancha}
                        </div>
                      </td>

                      <td style={{ padding: "14px 16px" }}>
                        {c.tipo || "—"}
                      </td>

                      <td style={{ padding: "14px 16px" }}>
                        {c.superficie || "—"}
                      </td>

                      <td style={{ padding: "14px 16px" }}>
                        {c.cubierta === "SI"
                          ? "Con cubierta"
                          : "Sin cubierta"}
                      </td>

                      <td
                        style={{
                          padding: "14px 16px",
                          color: "#166534",
                          fontWeight: 600,
                          whiteSpace: "nowrap",
                        }}
                      >
                        Bs.{" "}
                        {Number.isFinite(Number(c.precio_hora))
                          ? Number(c.precio_hora).toFixed(2)
                          : "0.00"}
                      </td>

                      <td style={{ padding: "14px 16px" }}>
                        <select
                          className="canchas-estado"
                          value={c.estado || ""}
                          onChange={(e) =>
                            handleCambiarEstado(
                              c,
                              e.target.value as EstadoCancha,
                            )
                          }
                          disabled={actualizandoEstado !== null}
                          aria-label={`Cambiar estado de ${c.nombre}`}
                          title="Selecciona para cambiar el estado"
                          style={{
                            padding: "6px 10px",
                            borderRadius: 9999,
                            border: `1px solid ${col.bg}`,
                            backgroundColor: col.bg,
                            color: col.fg,
                            fontSize: "0.78rem",
                            fontWeight: 600,
                            cursor: actualizando
                              ? "wait"
                              : "pointer",
                            opacity: actualizando ? 0.65 : 1,
                            maxWidth: 155,
                          }}
                        >
                          {!ESTADOS.includes(c.estado as EstadoCancha) &&
                            c.estado && (
                              <option value={c.estado}>
                                {nombreEstado(c.estado)}
                              </option>
                            )}

                          <option value="disponible">Disponible</option>
                          <option value="mantenimiento">Mantenimiento</option>
                          <option value="inactiva">Inactiva</option>
                        </select>

                        {actualizando && (
                          <div
                            style={{
                              fontSize: 11,
                              color: "#64748b",
                              marginTop: 4,
                            }}
                          >
                            Guardando...
                          </div>
                        )}
                      </td>

                      <td
                        style={{
                          padding: "14px 16px",
                          textAlign: "right",
                          whiteSpace: "nowrap",
                        }}
                      >
                        <button
                          type="button"
                          className="canchas-btn-editar"
                          onClick={() => abrirModalEditar(c)}
                          style={{
                            marginRight: 8,
                            padding: "6px 12px",
                            borderRadius: 6,
                            border: "1px solid #b7d7c4",
                            backgroundColor: "#f0fdf4",
                            color: "#146c43",
                            cursor: "pointer",
                            fontWeight: 500,
                            fontSize: "0.8rem",
                          }}
                        >
                          ✏️ Editar
                        </button>

                        <button
                          type="button"
                          className="canchas-btn-eliminar"
                          onClick={() => handleEliminar(c)}
                          disabled={eliminando !== null}
                          style={{
                            padding: "6px 12px",
                            borderRadius: 6,
                            border: "1px solid #fecaca",
                            backgroundColor: "#fef2f2",
                            color: "#dc2626",
                            cursor:
                              eliminando !== null
                                ? "wait"
                                : "pointer",
                            fontWeight: 500,
                            fontSize: "0.8rem",
                            opacity:
                              eliminando === c.cod_cancha ? 0.6 : 1,
                          }}
                        >
                          {eliminando === c.cod_cancha
                            ? "Eliminando..."
                            : "🗑️ Eliminar"}
                        </button>
                      </td>
                    </tr>
                  );
                })}

                {canchasFiltradas.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      style={{
                        textAlign: "center",
                        padding: "40px 16px",
                        color: "#64748b",
                      }}
                    >
                      {hayFiltros
                        ? "Ninguna cancha coincide con tu búsqueda."
                        : "No hay canchas registradas actualmente."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {mostrarModal && (
        <div
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !guardando) {
              setMostrarModal(false);
            }
          }}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(15,23,42,0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
            zIndex: 50,
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-modal-cancha"
            style={{
              backgroundColor: "white",
              padding: 24,
              borderRadius: 12,
              width: "100%",
              maxWidth: 440,
              maxHeight: "90vh",
              overflowY: "auto",
              boxShadow: "0 10px 25px rgba(0,0,0,0.15)",
            }}
          >
            <h2
              id="titulo-modal-cancha"
              style={{
                marginTop: 0,
                fontSize: "1.25rem",
                color: "#0f172a",
              }}
            >
              {canchaEditando ? "Editar cancha" : "Nueva cancha"}
            </h2>

            <form
              onSubmit={handleSubmit}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 12,
              }}
            >
              <label style={estiloEtiqueta}>
                Nombre
                <input
                  className="canchas-campo"
                  type="text"
                  name="nombre"
                  placeholder="Ej. Cancha Fútbol 1"
                  value={formData.nombre}
                  onChange={handleChange}
                  required
                  style={estiloInput}
                />
              </label>

              <label style={estiloEtiqueta}>
                Tipo
                <input
                  className="canchas-campo"
                  type="text"
                  name="tipo"
                  placeholder="Ej. Fútbol, Básquetbol"
                  value={formData.tipo}
                  onChange={handleChange}
                  required
                  style={estiloInput}
                />
              </label>

              <label style={estiloEtiqueta}>
                Superficie
                <input
                  className="canchas-campo"
                  type="text"
                  name="superficie"
                  placeholder="Ej. Césped sintético, Parquet"
                  value={formData.superficie}
                  onChange={handleChange}
                  required
                  style={estiloInput}
                />
              </label>

              <label style={estiloEtiqueta}>
                Cubierta
                <select
                  className="canchas-campo"
                  name="cubierta"
                  value={formData.cubierta}
                  onChange={handleChange}
                  style={estiloInput}
                >
                  <option value="NO">Sin cubierta</option>
                  <option value="SI">Con cubierta</option>
                </select>
              </label>

              <label style={estiloEtiqueta}>
                Precio por hora (Bs.)
                <input
                  className="canchas-campo"
                  type="number"
                  name="precio_hora"
                  placeholder="Ej. 120"
                  value={formData.precio_hora}
                  onChange={handleChange}
                  required
                  min={0}
                  step="0.01"
                  style={estiloInput}
                />
              </label>

              <label style={estiloEtiqueta}>
                Estado
                <select
                  className="canchas-campo"
                  name="estado"
                  value={formData.estado}
                  onChange={handleChange}
                  style={estiloInput}
                >
                  <option value="disponible">Disponible</option>
                  <option value="mantenimiento">Mantenimiento</option>
                  <option value="inactiva">Inactiva</option>
                </select>
              </label>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 8,
                  marginTop: 12,
                }}
              >
                <button
                  type="button"
                  onClick={() => setMostrarModal(false)}
                  disabled={guardando}
                  style={{
                    padding: "8px 16px",
                    borderRadius: 6,
                    border: "1px solid #cbd5e1",
                    backgroundColor: "white",
                    cursor: "pointer",
                  }}
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  disabled={guardando}
                  style={{
                    padding: "8px 16px",
                    borderRadius: 6,
                    border: "none",
                    backgroundColor: "#198754",
                    color: "white",
                    fontWeight: 600,
                    cursor: guardando ? "wait" : "pointer",
                    opacity: guardando ? 0.7 : 1,
                  }}
                >
                  {guardando ? "Guardando..." : "Guardar cambios"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
