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
  imagen_url?: string | null; // foto propia de la cancha (guardada en la BD)
}

type EstadoCancha = "disponible" | "mantenimiento" | "inactiva";

const ESTADOS: EstadoCancha[] = ["disponible", "mantenimiento", "inactiva"];

const FORM_VACIO = {
  nombre: "",
  tipo: "",
  superficie: "",
  precio_hora: "",
  cubierta: "NO",
  estado: "disponible",
  imagen_url: "",
};

const VERDE = "#059669";
const VERDE_OSCURO = "#047857";

const MENU = [
  { href: "/gestion-canchas", icono: "🏠", texto: "Inicio" },
  { href: "/gestion-canchas/canchas", icono: "🏟️", texto: "Canchas" },
  { href: "/gestion-canchas/horarios", icono: "🕐", texto: "Horarios" },
  { href: "/analitica", icono: "📊", texto: "Analítica de Datos" },
];

const estiloCampo: React.CSSProperties = {
  padding: "10px 14px",
  border: "1px solid #e2e8f0",
  borderRadius: 10,
  background: "white",
  fontSize: 14,
  color: "#1e293b",
};

const estiloInput: React.CSSProperties = {
  padding: "10px 12px",
  borderRadius: 8,
  border: "1px solid #cbd5e1",
  fontSize: 14,
  width: "100%",
  boxSizing: "border-box",
  background: "white",
};

const estiloEtiqueta: React.CSSProperties = {
  display: "grid",
  gap: 4,
  fontSize: 13,
  color: "#475569",
};

function colorEstado(estado: string) {
  if (estado === "disponible") return { bg: "#d1fae5", fg: "#065f46" };
  if (estado === "mantenimiento") return { bg: "#fef3c7", fg: "#92400e" };
  return { bg: "#ffe4e6", fg: "#9f1239" };
}

function nombreEstado(estado: string) {
  if (estado === "disponible") return "Disponible";
  if (estado === "mantenimiento") return "Mantenimiento";
  if (estado === "inactiva") return "Inactiva";
  return estado || "Sin estado";
}

// Detecta el deporte por el texto del tipo (tolera acentos y texto mal codificado)
function detectarDeporte(tipo: string) {
  const t = (tipo || "").toLowerCase();
  if (/f.{0,3}tbol|futsal|futbol/.test(t)) return "futbol";
  if (/squet|basket/.test(t)) return "basquet";
  if (/leibol|voley|volei/.test(t)) return "voley";
  if (/tenis/.test(t)) return "tenis";
  if (/padel|p.{0,2}del/.test(t)) return "padel";
  return "otro";
}

const PALETAS: Record<
  string,
  { top: string; lado1: string; lado2: string; borde: string }
> = {
  futbol: { top: "#4ade80", lado1: "#16a34a", lado2: "#15803d", borde: "#22c55e" },
  basquet: { top: "#f97316", lado1: "#c2410c", lado2: "#9a3412", borde: "#fb923c" },
  voley: { top: "#fde68a", lado1: "#f59e0b", lado2: "#d97706", borde: "#fcd34d" },
  tenis: { top: "#15803d", lado1: "#c2410c", lado2: "#9a3412", borde: "#ea580c" },
  padel: { top: "#0284c7", lado1: "#075985", lado2: "#0c4a6e", borde: "#38bdf8" },
  otro: { top: "#94a3b8", lado1: "#64748b", lado2: "#475569", borde: "#cbd5e1" },
};

// Iconos de línea para las acciones de cada tarjeta
function IconoEditar() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
      <path d="m15 5 4 4" />
    </svg>
  );
}

function IconoEliminar() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 6h18" />
      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
      <line x1="10" x2="10" y1="11" y2="17" />
      <line x1="14" x2="14" y1="11" y2="17" />
    </svg>
  );
}

function Ilustracion({ tipo }: { tipo: string }) {
  const deporte = detectarDeporte(tipo);
  const p = PALETAS[deporte];
  const lineas = deporte === "voley" ? "#2563eb" : "rgba(255,255,255,0.9)";

  return (
    <svg
      viewBox="0 0 200 115"
      width="100%"
      height="100%"
      role="img"
      aria-label={`Cancha de ${tipo || "deporte"}`}
      style={{ maxHeight: 130 }}
    >
      {/* grosor */}
      <polygon points="10,52 100,92 100,106 10,66" fill={p.lado1} />
      <polygon points="190,52 100,92 100,106 190,66" fill={p.lado2} />
      {/* superficie */}
      <polygon points="100,12 190,52 100,92 10,52" fill={p.borde} />
      <polygon points="100,20 176,54 100,86 24,54" fill={p.top} />
      {/* líneas de juego */}
      <polygon
        points="100,20 176,54 100,86 24,54"
        fill="none"
        stroke={lineas}
        strokeWidth="1.5"
      />
      <line x1="62" y1="37" x2="138" y2="71" stroke={lineas} strokeWidth="1.5" />
      {deporte !== "voley" && deporte !== "tenis" && deporte !== "padel" && (
        <ellipse
          cx="100"
          cy="54"
          rx="14"
          ry="7"
          fill="none"
          stroke={lineas}
          strokeWidth="1.5"
        />
      )}
      {(deporte === "tenis" || deporte === "padel" || deporte === "voley") && (
        <line
          x1="62"
          y1="37"
          x2="138"
          y2="71"
          stroke={deporte === "voley" ? "#1d4ed8" : "white"}
          strokeWidth="3"
        />
      )}
    </svg>
  );
}

// Fotos de reemplazo por deporte: guárdalas en  public/canchas/
const FOTOS: Record<string, string> = {
  futbol: "/canchas/futbol.jpg",
  basquet: "/canchas/basquet.jpg",
  voley: "/canchas/voley.jpg",
  tenis: "/canchas/tenis.jpg",
  padel: "/canchas/padel.jpg",
  otro: "/canchas/otro.jpg",
};

// Orden: 1) foto propia de la cancha (imagen_url)  2) foto por deporte  3) ilustración
function FotoCancha({ cancha }: { cancha: Cancha }) {
  const [intento, setIntento] = useState(0);
  const fuentes = [cancha.imagen_url, FOTOS[detectarDeporte(cancha.tipo)]].filter(
    (f): f is string => Boolean(f),
  );

  if (intento >= fuentes.length) {
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          padding: "36px 24px 16px",
          boxSizing: "border-box",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Ilustracion tipo={cancha.tipo} />
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={fuentes[intento]}
      alt={`Cancha de ${cancha.tipo || "deporte"}`}
      onError={() => setIntento((i) => i + 1)}
      style={{
        width: "100%",
        height: "100%",
        objectFit: "cover",
        display: "block",
      }}
    />
  );
}

// Lee un archivo de imagen, lo reduce (máx. 800 px) y lo devuelve como data URL JPEG
const MAX_LADO = 800;

function leerImagen(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () =>
        reject(new Error("El archivo no es una imagen válida."));
      img.onload = () => {
        const escala = Math.min(1, MAX_LADO / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * escala);
        canvas.height = Math.round(img.height * escala);
        canvas
          .getContext("2d")!
          .drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export default function CanchasPage() {
  const [canchas, setCanchas] = useState<Cancha[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("");
  const [mostrarModal, setMostrarModal] = useState(false);
  const [canchaEditando, setCanchaEditando] = useState<Cancha | null>(null);
  const [formData, setFormData] = useState(FORM_VACIO);
  const [actualizandoEstado, setActualizandoEstado] = useState<number | null>(
    null,
  );
  const [guardando, setGuardando] = useState(false);
  const [eliminando, setEliminando] = useState<number | null>(null);
  const [mensaje, setMensaje] = useState("");
  const [imagenArchivo, setImagenArchivo] = useState<File | null>(null);
  const [quitarImagenPendiente, setQuitarImagenPendiente] = useState(false);

  const tiposCancha = Array.from(
    new Set(canchas.map((cancha) => cancha.tipo).filter(Boolean)),
  ).sort();

  const textoBusqueda = busqueda.trim().toLowerCase();

  const canchasFiltradas = canchas.filter((cancha) => {
    const coincideTipo = !filtroTipo || cancha.tipo === filtroTipo;
    const coincideEstado = !filtroEstado || cancha.estado === filtroEstado;
    const coincideTexto =
      !textoBusqueda ||
      [cancha.nombre, cancha.tipo, cancha.superficie, String(cancha.cod_cancha)]
        .join(" ")
        .toLowerCase()
        .includes(textoBusqueda);

    return coincideTipo && coincideEstado && coincideTexto;
  });

  const hayFiltros = Boolean(busqueda || filtroTipo || filtroEstado);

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
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleImagen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // permite volver a elegir el mismo archivo
    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Selecciona un archivo de imagen (JPG, PNG, WEBP).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("La imagen no debe superar los 5 MB.");
      return;
    }

    try {
      setError("");
      const dataUrl = await leerImagen(file);
      setFormData((prev) => ({ ...prev, imagen_url: dataUrl }));
      setImagenArchivo(file);
      setQuitarImagenPendiente(false);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Error al cargar la imagen.",
      );
    }
  };

  const quitarImagen = () => {
    setFormData((prev) => ({ ...prev, imagen_url: "" }));
    setImagenArchivo(null);
    setQuitarImagenPendiente(Boolean(canchaEditando?.imagen_url));
  };

  const abrirModalCrear = () => {
    setCanchaEditando(null);
    setFormData({ ...FORM_VACIO });
    setImagenArchivo(null);
    setQuitarImagenPendiente(false);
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
      imagen_url: cancha.imagen_url ?? "",
    });
    setImagenArchivo(null);
    setQuitarImagenPendiente(false);
    setError("");
    setMensaje("");
    setMostrarModal(true);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (guardando) return;

    try {
      setGuardando(true);
      setError("");
      setMensaje("");

      if (canchaEditando) {
        await CanchasService.update(canchaEditando.cod_cancha, formData);

        if (imagenArchivo) {
          await CanchasService.subirImagen(
            canchaEditando.cod_cancha,
            imagenArchivo,
          );
        } else if (quitarImagenPendiente) {
          await CanchasService.quitarImagen(canchaEditando.cod_cancha);
        }

        if (formData.estado !== canchaEditando.estado) {
          await CanchasService.updateEstado(
            canchaEditando.cod_cancha,
            formData.estado,
          );
        }

        setMensaje("Cancha actualizada correctamente.");
      } else {
        const creada = await CanchasService.create(formData);
        if (imagenArchivo) {
          await CanchasService.subirImagen(creada.cod_cancha, imagenArchivo);
        }
        setMensaje("Cancha registrada correctamente.");
      }

      setMostrarModal(false);
      await cargarCanchas();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Error al guardar la cancha.",
      );
    } finally {
      setGuardando(false);
    }
  };

  const handleCambiarEstado = async (
    cancha: Cancha,
    nuevoEstado: EstadoCancha,
  ) => {
    if (cancha.estado === nuevoEstado || actualizandoEstado !== null) {
      return;
    }

    try {
      setActualizandoEstado(cancha.cod_cancha);
      setError("");
      setMensaje("");

      await CanchasService.updateEstado(cancha.cod_cancha, nuevoEstado);

      setCanchas((prev) =>
        prev.map((c) =>
          c.cod_cancha === cancha.cod_cancha ? { ...c, estado: nuevoEstado } : c,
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
        prev.filter((c) => c.cod_cancha !== cancha.cod_cancha),
      );

      setMensaje("Cancha eliminada correctamente.");
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Error al eliminar la cancha.",
      );
    } finally {
      setEliminando(null);
    }
  };

  return (
    <div
      style={{
        display: "flex",
        minHeight: "100vh",
        backgroundColor: "#f1f5f9",
        fontFamily:
          "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      <style>{`
        .cc-menu-item { transition: background-color .15s ease; }
        .cc-menu-item:hover { background-color: #f1f5f9; }
        .cc-card { transition: box-shadow .15s ease, transform .15s ease; }
        .cc-card:hover { box-shadow: 0 8px 20px rgba(15,23,42,0.08); transform: translateY(-2px); }
        .cc-icono { transition: background-color .15s ease, color .15s ease, transform .15s ease; }
        .cc-icono:hover:not(:disabled) { background-color: #ffffff !important; color: ${VERDE_OSCURO} !important; transform: scale(1.06); }
        .cc-icono-eliminar:hover:not(:disabled) { background-color: #fef2f2 !important; color: #dc2626 !important; }
        .cc-campo:focus { outline: 2px solid ${VERDE}; outline-offset: 1px; }
        .cc-estado:focus-visible { outline: 2px solid ${VERDE}; outline-offset: 2px; }
        .cc-btn-nueva:hover { background-color: ${VERDE_OSCURO} !important; }
        @media (max-width: 860px) {
          .cc-sidebar { display: none !important; }
        }
      `}</style>

      {/* ===== Barra lateral ===== */}
      <aside
        className="cc-sidebar"
        style={{
          width: 250,
          flexShrink: 0,
          backgroundColor: "white",
          borderRight: "1px solid #e2e8f0",
          padding: "24px 16px",
          position: "sticky",
          top: 0,
          height: "100vh",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "0 8px",
            marginBottom: 28,
          }}
        >
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 10,
              backgroundColor: VERDE,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 20,
            }}
          >
            ⚽
          </div>
          <span style={{ fontWeight: 700, fontSize: "1.05rem", color: "#0f172a" }}>
            Sistema de Reservas
          </span>
        </div>

        <nav style={{ display: "grid", gap: 4 }}>
          {MENU.map((item) => {
            const activo = item.href === "/gestion-canchas/canchas";
            return (
              <Link
                key={item.href}
                href={item.href}
                className="cc-menu-item"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "10px 12px",
                  borderRadius: 10,
                  textDecoration: "none",
                  fontSize: "0.95rem",
                  fontWeight: activo ? 600 : 500,
                  color: activo ? VERDE_OSCURO : "#475569",
                  backgroundColor: activo ? "#ecfdf5" : "transparent",
                }}
              >
                <span aria-hidden="true">{item.icono}</span>
                {item.texto}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* ===== Contenido ===== */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <header
          style={{
            backgroundColor: "white",
            borderBottom: "1px solid #e2e8f0",
            padding: "16px 32px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 16,
          }}
        >
          <h1
            style={{
              fontSize: "1.6rem",
              fontWeight: 700,
              color: "#0f172a",
              margin: 0,
            }}
          >
            Gestión de Canchas
          </h1>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <div style={{ position: "relative" }}>
              <span
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: 12,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "#94a3b8",
                  fontSize: 14,
                }}
              >
                🔍
              </span>
              <input
                type="search"
                className="cc-campo"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por nombre, tipo, superficie o código"
                aria-label="Buscar canchas"
                style={{
                  ...estiloCampo,
                  background: "#f8fafc",
                  paddingLeft: 36,
                  width: 320,
                  maxWidth: "100%",
                }}
              />
            </div>

            <button
              type="button"
              className="cc-btn-nueva"
              onClick={abrirModalCrear}
              style={{
                backgroundColor: VERDE,
                color: "white",
                border: "none",
                padding: "10px 18px",
                borderRadius: 10,
                fontWeight: 600,
                cursor: "pointer",
                boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
              }}
            >
              + Añadir Cancha
            </button>
          </div>
        </header>

        <main style={{ padding: "24px 32px 40px" }}>
          <p style={{ color: "#64748b", margin: "0 0 16px" }}>
            Administra el catálogo de canchas deportivas registradas
          </p>

          {error && (
            <div
              role="alert"
              style={{
                backgroundColor: "#fef2f2",
                color: "#991b1b",
                padding: "12px 16px",
                borderRadius: 10,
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
                backgroundColor: "#ecfdf5",
                color: "#065f46",
                padding: "12px 16px",
                borderRadius: 10,
                border: "1px solid #a7f3d0",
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

          {/* Filtros */}
          <div
            style={{
              display: "flex",
              gap: 12,
              flexWrap: "wrap",
              marginBottom: 8,
            }}
          >
            <select
              className="cc-campo"
              value={filtroTipo}
              onChange={(e) => setFiltroTipo(e.target.value)}
              aria-label="Filtrar por tipo de cancha"
              style={{ ...estiloCampo, minWidth: 180 }}
            >
              <option value="">Todos los tipos</option>
              {tiposCancha.map((tipo) => (
                <option key={tipo} value={tipo}>
                  {tipo}
                </option>
              ))}
            </select>

            <select
              className="cc-campo"
              value={filtroEstado}
              onChange={(e) => setFiltroEstado(e.target.value)}
              aria-label="Filtrar por estado"
              style={{ ...estiloCampo, minWidth: 180 }}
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
                marginBottom: 16,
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
                    color: VERDE_OSCURO,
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
            <div style={{ textAlign: "center", padding: 48, color: "#64748b" }}>
              Cargando canchas...
            </div>
          ) : canchasFiltradas.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                padding: "48px 16px",
                color: "#64748b",
                backgroundColor: "white",
                borderRadius: 16,
                border: "1px solid #e2e8f0",
              }}
            >
              {hayFiltros
                ? "Ninguna cancha coincide con tu búsqueda."
                : "No hay canchas registradas actualmente."}
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
                gap: 20,
              }}
            >
              {canchasFiltradas.map((c) => {
                const col = colorEstado(c.estado);
                const actualizando = actualizandoEstado === c.cod_cancha;

                return (
                  <article
                    key={c.cod_cancha}
                    className="cc-card"
                    style={{
                      backgroundColor: "white",
                      borderRadius: 16,
                      border: "1px solid #e2e8f0",
                      overflow: "hidden",
                      display: "flex",
                      flexDirection: "column",
                    }}
                  >
                    {/* Imagen + acciones */}
                    <div
                      style={{
                        position: "relative",
                        backgroundColor: "#f1f5f9",
                        padding: 0,
                        height: 170,
                        boxSizing: "border-box",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          position: "absolute",
                          top: 10,
                          right: 10,
                          zIndex: 1,
                          display: "flex",
                          gap: 6,
                        }}
                      >
                        <button
                          type="button"
                          className="cc-icono"
                          onClick={() => abrirModalEditar(c)}
                          title="Editar cancha"
                          aria-label={`Editar ${c.nombre}`}
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 10,
                            border: "1px solid rgba(255,255,255,0.6)",
                            backgroundColor: "rgba(255,255,255,0.92)",
                            backdropFilter: "blur(6px)",
                            boxShadow: "0 2px 6px rgba(15,23,42,0.15)",
                            color: "#475569",
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            padding: 0,
                          }}
                        >
                          <IconoEditar />
                        </button>

                        <button
                          type="button"
                          className="cc-icono cc-icono-eliminar"
                          onClick={() => handleEliminar(c)}
                          disabled={eliminando !== null}
                          title="Eliminar cancha"
                          aria-label={`Eliminar ${c.nombre}`}
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 10,
                            border: "1px solid rgba(255,255,255,0.6)",
                            backgroundColor: "rgba(255,255,255,0.92)",
                            backdropFilter: "blur(6px)",
                            boxShadow: "0 2px 6px rgba(15,23,42,0.15)",
                            color: "#475569",
                            cursor: eliminando !== null ? "wait" : "pointer",
                            opacity: eliminando === c.cod_cancha ? 0.5 : 1,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            padding: 0,
                          }}
                        >
                          <IconoEliminar />
                        </button>
                      </div>

                      <FotoCancha
                        key={`${c.cod_cancha}-${c.imagen_url?.length ?? 0}`}
                        cancha={c}
                      />
                    </div>

                    {/* Datos */}
                    <div
                      style={{
                        padding: 20,
                        display: "flex",
                        flexDirection: "column",
                        gap: 14,
                        flex: 1,
                      }}
                    >
                      <div>
                        <h2
                          style={{
                            margin: 0,
                            fontSize: "1.1rem",
                            fontWeight: 700,
                            color: "#0f172a",
                          }}
                        >
                          {c.nombre || "—"}
                        </h2>
                        <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>
                          Código #{c.cod_cancha}
                        </div>
                      </div>

                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr 1fr",
                          gap: 12,
                          fontSize: "0.9rem",
                        }}
                      >
                        <div>
                          <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>
                            Tipo
                          </div>
                          <div style={{ color: "#1e293b", fontWeight: 500 }}>
                            {c.tipo || "—"}
                          </div>
                        </div>
                        <div>
                          <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>
                            Superficie
                          </div>
                          <div style={{ color: "#1e293b", fontWeight: 500 }}>
                            {c.superficie || "—"}
                          </div>
                        </div>
                        <div style={{ gridColumn: "1 / -1" }}>
                          <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>
                            Cubierta
                          </div>
                          <div style={{ color: "#1e293b", fontWeight: 500 }}>
                            {c.cubierta === "SI" ? "Con cubierta" : "Sin cubierta"}
                          </div>
                        </div>
                      </div>

                      <div
                        style={{
                          marginTop: "auto",
                          paddingTop: 14,
                          borderTop: "1px solid #f1f5f9",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
                        }}
                      >
                        <div>
                          <div
                            style={{
                              fontSize: "0.7rem",
                              color: "#94a3b8",
                              letterSpacing: 0.4,
                              textTransform: "uppercase",
                            }}
                          >
                            Precio/hora
                          </div>
                          <div
                            style={{
                              fontSize: "1.2rem",
                              fontWeight: 700,
                              color: "#0f172a",
                              whiteSpace: "nowrap",
                            }}
                          >
                            Bs.{" "}
                            {Number.isFinite(Number(c.precio_hora))
                              ? Number(c.precio_hora).toFixed(2)
                              : "0.00"}
                          </div>
                        </div>

                        <div style={{ textAlign: "right" }}>
                          <select
                            className="cc-estado"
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
                              cursor: actualizando ? "wait" : "pointer",
                              opacity: actualizando ? 0.65 : 1,
                              maxWidth: 150,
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
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </main>
      </div>

      {/* ===== Modal crear / editar ===== */}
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
              borderRadius: 16,
              width: "100%",
              maxWidth: 440,
              maxHeight: "90vh",
              overflowY: "auto",
              boxShadow: "0 10px 25px rgba(0,0,0,0.15)",
            }}
          >
            <h2
              id="titulo-modal-cancha"
              style={{ marginTop: 0, fontSize: "1.25rem", color: "#0f172a" }}
            >
              {canchaEditando ? "Editar cancha" : "Nueva cancha"}
            </h2>

            <form
              onSubmit={handleSubmit}
              style={{ display: "flex", flexDirection: "column", gap: 12 }}
            >
              {/* Imagen de la cancha */}
              <div style={estiloEtiqueta}>
                Imagen de la cancha
                <div
                  style={{
                    height: 150,
                    borderRadius: 10,
                    border: "1px dashed #cbd5e1",
                    background: "#f8fafc",
                    overflow: "hidden",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#94a3b8",
                    fontSize: 13,
                  }}
                >
                  {formData.imagen_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={formData.imagen_url}
                      alt="Vista previa"
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                      }}
                    />
                  ) : (
                    "Sin imagen (se usará la foto por defecto)"
                  )}
                </div>

                <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                  <label
                    style={{
                      padding: "8px 14px",
                      borderRadius: 8,
                      border: "1px solid #cbd5e1",
                      background: "white",
                      cursor: "pointer",
                      fontSize: 13,
                      color: "#1e293b",
                    }}
                  >
                    {formData.imagen_url ? "Cambiar imagen" : "Subir imagen"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleImagen}
                      style={{ display: "none" }}
                    />
                  </label>

                  {formData.imagen_url && (
                    <button
                      type="button"
                      onClick={quitarImagen}
                      style={{
                        padding: "8px 14px",
                        borderRadius: 8,
                        border: "1px solid #fecaca",
                        background: "#fef2f2",
                        color: "#991b1b",
                        cursor: "pointer",
                        fontSize: 13,
                      }}
                    >
                      Quitar
                    </button>
                  )}
                </div>
              </div>

              <label style={estiloEtiqueta}>
                Nombre
                <input
                  className="cc-campo"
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
                  className="cc-campo"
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
                  className="cc-campo"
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
                  className="cc-campo"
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
                  className="cc-campo"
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
                  className="cc-campo"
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
                    padding: "9px 16px",
                    borderRadius: 8,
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
                    padding: "9px 16px",
                    borderRadius: 8,
                    border: "none",
                    backgroundColor: VERDE,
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
