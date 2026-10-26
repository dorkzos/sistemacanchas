"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CanchasService } from "@/services/api";

interface Cancha {
  cod_cancha: number;
  nombre: string;
  tipo: string;
  superficie: string;
  precio_hora: number;
  cubierta: string;
  estado: string;
  imagen_url?: string | null;
}

type EstadoCancha = "disponible" | "mantenimiento" | "inactiva";

const ESTADOS: EstadoCancha[] = ["disponible", "mantenimiento", "inactiva"];

const VERDE = "#059669";
const VERDE_OSCURO = "#047857";

const estiloCampo: React.CSSProperties = {
  padding: "10px 14px",
  border: "1px solid #e2e8f0",
  borderRadius: 10,
  background: "white",
  fontSize: 14,
  color: "#1e293b",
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
      <polygon points="10,52 100,92 100,106 10,66" fill={p.lado1} />
      <polygon points="190,52 100,92 100,106 190,66" fill={p.lado2} />
      <polygon points="100,12 190,52 100,92 10,52" fill={p.borde} />
      <polygon points="100,20 176,54 100,86 24,54" fill={p.top} />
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

// Fotos por deporte: están en  frontend/public/canchas/
const FOTOS: Record<string, string> = {
  futbol: "/canchas/futbol.jpg",
  basquet: "/canchas/basquet.jpg",
  voley: "/canchas/voley.jpg",
  tenis: "/canchas/tenis.jpg",
  padel: "/canchas/padel.jpg",
  otro: "/canchas/otro.jpg",
};

// Orden: 1) foto propia de la cancha  2) foto por deporte  3) ilustración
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

export default function CatalogoCanchasPage() {
  const router = useRouter();
  const [sesionLista, setSesionLista] = useState(false);
  const [esEmpleado, setEsEmpleado] = useState(false);
  const [canchas, setCanchas] = useState<Cancha[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("");
  const [actualizandoEstado, setActualizandoEstado] = useState<number | null>(
    null,
  );

  // Solo usuarios con sesión iniciada pueden ver el catálogo.
  // El rol decide qué se muestra: EMPLEADO ve todas y cambia el estado;
  // el resto (cliente) ve solo las disponibles y puede reservar.
  useEffect(() => {
    const token =
      window.localStorage.getItem("access_token") ??
      window.localStorage.getItem("token");
    if (!token) {
      router.replace("/login");
      return;
    }

    try {
      const raw = window.localStorage.getItem("usuario");
      const usuario = raw ? (JSON.parse(raw) as { rol?: string }) : null;
      setEsEmpleado(usuario?.rol === "EMPLEADO");
    } catch {
      setEsEmpleado(false);
    }

    setSesionLista(true);
  }, [router]);

  useEffect(() => {
    if (!sesionLista) return;

    const cargar = async () => {
      try {
        setLoading(true);

        if (esEmpleado) {
          const data = await CanchasService.getAll<Cancha>();
          setCanchas(data);
        } else {
          const data = await CanchasService.getPublicas<Cancha>();
          // El cliente solo ve las canchas disponibles
          setCanchas(data.filter((c) => c.estado === "disponible"));
        }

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

    cargar();
  }, [sesionLista, esEmpleado]);

  const handleCambiarEstado = async (
    cancha: Cancha,
    nuevoEstado: EstadoCancha,
  ) => {
    if (cancha.estado === nuevoEstado || actualizandoEstado !== null) return;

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
    } finally {
      setActualizandoEstado(null);
    }
  };

  if (!sesionLista) {
    return (
      <main
        style={{
          minHeight: "100vh",
          background: "#f0fdf4",
          display: "grid",
          placeItems: "center",
          color: "#14532d",
        }}
      >
        Validando sesión...
      </main>
    );
  }

  const tiposCancha = Array.from(
    new Set(canchas.map((c) => c.tipo).filter(Boolean)),
  ).sort();

  const textoBusqueda = busqueda.trim().toLowerCase();

  const canchasFiltradas = canchas.filter((c) => {
    const coincideTipo = !filtroTipo || c.tipo === filtroTipo;
    const coincideEstado = !filtroEstado || c.estado === filtroEstado;
    const coincideTexto =
      !textoBusqueda ||
      [c.nombre, c.tipo, c.superficie].join(" ").toLowerCase().includes(textoBusqueda);
    return coincideTipo && coincideEstado && coincideTexto;
  });

  const hayFiltros = Boolean(busqueda || filtroTipo || filtroEstado);

  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "#f1f5f9",
        fontFamily:
          "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      <style>{`
        .cc-card { transition: box-shadow .15s ease, transform .15s ease; }
        .cc-card:hover { box-shadow: 0 8px 20px rgba(15,23,42,0.08); transform: translateY(-2px); }
        .cc-campo:focus { outline: 2px solid ${VERDE}; outline-offset: 1px; }
        .cc-estado:focus-visible { outline: 2px solid ${VERDE}; outline-offset: 2px; }
        .cc-reservar { transition: background-color .15s ease; }
        .cc-reservar:hover { background-color: ${VERDE_OSCURO} !important; }
        .cc-volver:hover { background-color: rgba(255,255,255,0.15) !important; }
      `}</style>

      <header
        style={{
          background: VERDE,
          color: "white",
          padding: "16px 32px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <strong>Sistema de Reservas</strong>
        <Link
          href="/portal"
          className="cc-volver"
          style={{
            color: "white",
            textDecoration: "none",
            border: "1px solid white",
            borderRadius: 6,
            padding: "6px 12px",
            fontSize: 14,
          }}
        >
          ← Volver al portal
        </Link>
      </header>

      <main style={{ maxWidth: 1200, margin: "0 auto", padding: "28px 24px 48px" }}>
        <h1 style={{ margin: 0, fontSize: "1.6rem", color: "#0f172a" }}>
          {esEmpleado ? "Canchas" : "Canchas disponibles"}
        </h1>
        <p style={{ color: "#64748b", margin: "6px 0 20px" }}>
          {esEmpleado
            ? "Consulta las canchas y actualiza su estado"
            : "Consulta las canchas deportivas, sus precios y su estado"}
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

        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 8 }}>
          <input
            type="search"
            className="cc-campo"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, tipo o superficie"
            aria-label="Buscar canchas"
            style={{ ...estiloCampo, width: 320, maxWidth: "100%" }}
          />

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

          {esEmpleado && (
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
          )}

          {hayFiltros && (
            <button
              type="button"
              onClick={() => {
                setBusqueda("");
                setFiltroTipo("");
                setFiltroEstado("");
              }}
              style={{
                background: "none",
                border: "none",
                color: VERDE_OSCURO,
                cursor: "pointer",
                fontWeight: 600,
                fontSize: "0.85rem",
                textDecoration: "underline",
              }}
            >
              Limpiar filtros
            </button>
          )}
        </div>

        {!loading && (
          <div style={{ color: "#64748b", fontSize: "0.85rem", margin: "8px 0 16px" }}>
            Mostrando {canchasFiltradas.length} de {canchas.length} canchas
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
              : "No hay canchas disponibles por el momento."}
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
                  <div
                    style={{
                      position: "relative",
                      backgroundColor: "#f1f5f9",
                      height: 170,
                      overflow: "hidden",
                    }}
                  >
                    <FotoCancha
                      key={`${c.cod_cancha}-${c.imagen_url?.length ?? 0}`}
                      cancha={c}
                    />
                  </div>

                  <div
                    style={{
                      padding: 20,
                      display: "flex",
                      flexDirection: "column",
                      gap: 14,
                      flex: 1,
                    }}
                  >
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

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: 12,
                        fontSize: "0.9rem",
                      }}
                    >
                      <div>
                        <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>Tipo</div>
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

                      {esEmpleado ? (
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
                      ) : (
                        <span
                          style={{
                            padding: "6px 12px",
                            borderRadius: 9999,
                            backgroundColor: col.bg,
                            color: col.fg,
                            fontSize: "0.78rem",
                            fontWeight: 600,
                          }}
                        >
                          {nombreEstado(c.estado)}
                        </span>
                      )}
                    </div>

                    {!esEmpleado && (
                      <Link
                        href="/reservas"
                        className="cc-reservar"
                        style={{
                          display: "block",
                          textAlign: "center",
                          backgroundColor: VERDE,
                          color: "white",
                          textDecoration: "none",
                          fontWeight: 600,
                          fontSize: 14,
                          padding: "10px 16px",
                          borderRadius: 10,
                        }}
                      >
                        Reservar esta cancha
                      </Link>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}