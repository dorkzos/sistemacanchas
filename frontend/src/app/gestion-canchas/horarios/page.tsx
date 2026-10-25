"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CanchasService,
  DisponibilidadService,
  HorariosService,
} from "@/services/api";

interface Cancha {
  cod_cancha: number;
  nombre: string;
  tipo?: string;
  imagen_url?: string | null; // opcional: foto propia de la cancha
}

interface Horario {
  cod_horario: number;
  hora_inicio: string;
  hora_fin: string;
}

const clave = (codCancha: number, codHorario: number) =>
  `${codCancha}-${codHorario}`;

const hora = (valor?: string) => (valor ? valor.slice(0, 5) : "—");

const rango = (h: Horario) => `${hora(h.hora_inicio)} - ${hora(h.hora_fin)}`;

// Horario de atención: solo horas exactas entre la apertura y el cierre
const HORA_APERTURA = 8; // primera hora de inicio posible: 08:00
const HORA_CIERRE = 23; // última hora de fin posible: 23:00
const HORAS = Array.from(
  { length: HORA_CIERRE - HORA_APERTURA + 1 },
  (_, i) => `${String(HORA_APERTURA + i).padStart(2, "0")}:00`,
);

const estiloSelect: React.CSSProperties = {
  width: "100%",
  padding: "9px 12px",
  borderRadius: 6,
  border: "1px solid #cbd5e1",
  fontSize: 14,
  background: "white",
};

const estiloBotonVerde: React.CSSProperties = {
  padding: "6px 12px",
  borderRadius: 6,
  border: "1px solid #b7d7c4",
  backgroundColor: "#f0fdf4",
  color: "#047857",
  cursor: "pointer",
  fontWeight: 500,
  fontSize: "0.8rem",
};

const estiloBotonRojo: React.CSSProperties = {
  padding: "6px 12px",
  borderRadius: 6,
  border: "1px solid #fecaca",
  backgroundColor: "#fef2f2",
  color: "#dc2626",
  cursor: "pointer",
  fontWeight: 500,
  fontSize: "0.8rem",
};

const estiloCerrar: React.CSSProperties = {
  padding: "8px 16px",
  borderRadius: 6,
  border: "none",
  backgroundColor: "#059669",
  color: "white",
  fontWeight: 600,
  cursor: "pointer",
};

const estiloFondoModal = (z: number): React.CSSProperties => ({
  position: "fixed",
  inset: 0,
  backgroundColor: "rgba(0,0,0,0.4)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 16,
  zIndex: z,
});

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
  background: "#f8fafc",
  fontSize: 14,
  color: "#1e293b",
};

// Detecta el deporte por el texto del tipo (tolera acentos y texto mal codificado)
function detectarDeporte(tipo?: string) {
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

function Ilustracion({ tipo }: { tipo?: string }) {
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
      style={{ maxHeight: 120 }}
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

// Fotos de reemplazo por deporte: guárdalas en  public/canchas/
const FOTOS: Record<string, string> = {
  futbol: "/canchas/futbol.jpg",
  basquet: "/canchas/basquet.jpg",
  voley: "/canchas/voley.jpg",
  tenis: "/canchas/tenis.jpg",
  padel: "/canchas/padel.jpg",
  otro: "/canchas/otro.jpg",
};

// Orden: 1) foto propia (imagen_url)  2) foto por deporte  3) ilustración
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
          padding: "16px 24px",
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
      style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
    />
  );
}

export default function HorariosPorCanchaPage() {
  const [canchas, setCanchas] = useState<Cancha[]>([]);
  const [horarios, setHorarios] = useState<Horario[]>([]);
  const [asignaciones, setAsignaciones] = useState<Set<string>>(new Set());
  const [pendientes, setPendientes] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busqueda, setBusqueda] = useState("");

  // Ventana: administrar horarios (lista)
  const [mostrarAdmin, setMostrarAdmin] = useState(false);

  // Ventana: crear / editar horario
  const [mostrarModal, setMostrarModal] = useState(false);
  const [horarioEditando, setHorarioEditando] = useState<Horario | null>(null);
  const [formData, setFormData] = useState({ hora_inicio: "", hora_fin: "" });
  const [errorForm, setErrorForm] = useState("");
  const [guardando, setGuardando] = useState(false);

  // Ventana: horarios de una cancha
  const [canchaAsignando, setCanchaAsignando] = useState<Cancha | null>(null);
  const [errorAsignar, setErrorAsignar] = useState("");
  const [guardandoTodos, setGuardandoTodos] = useState(false);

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
          const asignados = await DisponibilidadService.listar<Horario>(
            cancha.cod_cancha,
          );
          return asignados.map((h) => clave(cancha.cod_cancha, h.cod_horario));
        }),
      );

      setCanchas(dataCanchas);
      setHorarios(
        [...dataHorarios].sort((a, b) =>
          (a.hora_inicio ?? "").localeCompare(b.hora_inicio ?? ""),
        ),
      );
      setAsignaciones(new Set(grupos.flat()));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error desconocido");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarDatos();
  }, []);

  // Esc cierra la ventana que esté más arriba
  useEffect(() => {
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (mostrarModal) setMostrarModal(false);
      else if (mostrarAdmin) setMostrarAdmin(false);
      else if (canchaAsignando) setCanchaAsignando(null);
    };
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, [mostrarModal, mostrarAdmin, canchaAsignando]);

  // ---------- Horarios: crear / editar / eliminar ----------
  const abrirModalCrear = () => {
    setHorarioEditando(null);
    setFormData({ hora_inicio: "", hora_fin: "" });
    setErrorForm("");
    setMostrarModal(true);
  };

  const abrirModalEditar = (horario: Horario) => {
    setHorarioEditando(horario);
    setFormData({
      hora_inicio: hora(horario.hora_inicio),
      hora_fin: hora(horario.hora_fin),
    });
    setErrorForm("");
    setMostrarModal(true);
  };

  const cambiarInicio = (valor: string) => {
    setErrorForm("");
    // Si el fin ya no es posterior al nuevo inicio, se limpia
    setFormData((prev) => ({
      hora_inicio: valor,
      hora_fin: prev.hora_fin > valor ? prev.hora_fin : "",
    }));
  };

  const cambiarFin = (valor: string) => {
    setErrorForm("");
    setFormData((prev) => ({ ...prev, hora_fin: valor }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { hora_inicio: inicio, hora_fin: fin } = formData;

    if (!inicio || !fin) {
      setErrorForm("Elige la hora de inicio y la hora de fin.");
      return;
    }
    if (!inicio.endsWith(":00") || !fin.endsWith(":00")) {
      setErrorForm("Los horarios deben ser en horas exactas, por ejemplo 08:00.");
      return;
    }
    if (inicio >= fin) {
      setErrorForm("La hora de inicio debe ser menor que la hora de fin.");
      return;
    }

    // Evita que dos horarios se crucen
    const choque = horarios.find(
      (h) =>
        h.cod_horario !== horarioEditando?.cod_horario &&
        inicio < hora(h.hora_fin) &&
        fin > hora(h.hora_inicio),
    );
    if (choque) {
      setErrorForm(`Se cruza con el horario ${rango(choque)}.`);
      return;
    }

    try {
      setGuardando(true);
      if (horarioEditando)
        await HorariosService.update(horarioEditando.cod_horario, formData);
      else await HorariosService.create(formData);

      setMostrarModal(false);
      cargarDatos();
    } catch (err: unknown) {
      setErrorForm(
        err instanceof Error ? err.message : "Error al procesar la solicitud",
      );
    } finally {
      setGuardando(false);
    }
  };

  const handleEliminar = async (horario: Horario) => {
    if (
      !confirm(
        `¿Deseas eliminar el horario ${rango(horario)}? Dejará de estar disponible en las canchas que lo tienen asignado.`,
      )
    )
      return;

    try {
      await HorariosService.delete(horario.cod_horario);
      cargarDatos();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Error al eliminar el horario");
    }
  };

  // ---------- Disponibilidad: asignar / quitar ----------
  const aplicar = async (cancha: Cancha, codHorario: number, asignar: boolean) => {
    if (asignar) await DisponibilidadService.asignar(cancha.cod_cancha, codHorario);
    else await DisponibilidadService.quitar(cancha.cod_cancha, codHorario);

    const k = clave(cancha.cod_cancha, codHorario);
    setAsignaciones((prev) => {
      const nuevo = new Set(prev);
      if (asignar) nuevo.add(k);
      else nuevo.delete(k);
      return nuevo;
    });
  };

  const alternar = async (cancha: Cancha, horario: Horario) => {
    const k = clave(cancha.cod_cancha, horario.cod_horario);
    if (pendientes.has(k) || guardandoTodos) return;
    const asignar = !asignaciones.has(k);

    setErrorAsignar("");
    setPendientes((prev) => new Set(prev).add(k));
    try {
      await aplicar(cancha, horario.cod_horario, asignar);
    } catch (err: unknown) {
      setErrorAsignar(
        err instanceof Error ? err.message : "No se pudo actualizar el horario.",
      );
    } finally {
      setPendientes((prev) => {
        const nuevo = new Set(prev);
        nuevo.delete(k);
        return nuevo;
      });
    }
  };

  const cambiarTodos = async (cancha: Cancha, asignar: boolean) => {
    const objetivo = horarios.filter(
      (h) => asignaciones.has(clave(cancha.cod_cancha, h.cod_horario)) !== asignar,
    );
    if (objetivo.length === 0) return;

    setErrorAsignar("");
    setGuardandoTodos(true);
    try {
      for (const h of objetivo) await aplicar(cancha, h.cod_horario, asignar);
    } catch (err: unknown) {
      setErrorAsignar(
        err instanceof Error
          ? err.message
          : "No se pudieron actualizar los horarios.",
      );
    } finally {
      setGuardandoTodos(false);
    }
  };

  const abrirHorariosCancha = (cancha: Cancha) => {
    setErrorAsignar("");
    setCanchaAsignando(cancha);
  };

  // ---------- Datos derivados ----------
  const horariosAsignados = (c: Cancha) =>
    horarios.filter((h) => asignaciones.has(clave(c.cod_cancha, h.cod_horario)));

  const canchasConHorario = (h: Horario) =>
    canchas.filter((c) => asignaciones.has(clave(c.cod_cancha, h.cod_horario)))
      .length;

  const texto = busqueda.trim().toLowerCase();
  const canchasFiltradas = canchas.filter(
    (c) =>
      !texto ||
      `${c.nombre ?? ""} ${c.cod_cancha}`.toLowerCase().includes(texto),
  );

  const opcionesInicio = HORAS.slice(0, 23); // 00:00 a 22:00
  const opcionesFin = HORAS.filter((h) => h > formData.hora_inicio);

  // Agrupación por franja para la ventana de una cancha
  const franjas = [
    {
      titulo: "Mañana",
      items: horarios.filter((h) => hora(h.hora_inicio) < "12:00"),
    },
    {
      titulo: "Tarde y noche",
      items: horarios.filter((h) => hora(h.hora_inicio) >= "12:00"),
    },
  ].filter((f) => f.items.length > 0);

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
        .hd-menu-item { transition: background-color .15s ease; }
        .hd-menu-item:hover { background-color: #f1f5f9; }
        .hd-card { transition: box-shadow .15s ease, transform .15s ease; }
        .hd-card:hover { box-shadow: 0 8px 20px rgba(15,23,42,0.08); transform: translateY(-2px); }
        .hd-btn-ver:hover { background-color: #dbeafe !important; }
        .hd-btn-admin:hover { background-color: #ecfdf5 !important; }
        .hd-campo:focus { outline: 2px solid ${VERDE}; outline-offset: 1px; }
        .hd-btn-editar:hover { background-color: #dcfce7 !important; }
        .hd-btn-eliminar:hover { background-color: #fee2e2 !important; }
        @media (max-width: 860px) {
          .hd-sidebar { display: none !important; }
        }
      `}</style>

      {/* ===== Barra lateral ===== */}
      <aside
        className="hd-sidebar"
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
              flexShrink: 0,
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
            const activo = item.href === "/gestion-canchas/horarios";
            return (
              <Link
                key={item.href}
                href={item.href}
                className="hd-menu-item"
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
            Horarios por Cancha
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
                className="hd-campo"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar cancha"
                aria-label="Buscar cancha"
                style={{
                  ...estiloCampo,
                  paddingLeft: 36,
                  width: 260,
                  maxWidth: "100%",
                }}
              />
            </div>

            <button
              type="button"
              className="hd-btn-admin"
              onClick={() => setMostrarAdmin(true)}
              style={{
                backgroundColor: "white",
                color: VERDE_OSCURO,
                border: `1px solid ${VERDE}`,
                padding: "10px 18px",
                borderRadius: 10,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Administrar horarios
            </button>
          </div>
        </header>

        <main style={{ padding: "24px 32px 40px" }}>
          <p style={{ color: "#64748b", margin: "0 0 16px" }}>
            Define en qué horarios está disponible cada cancha
          </p>

          {error && (
            <div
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

          {loading ? (
            <div style={{ textAlign: "center", padding: 48, color: "#64748b" }}>
              Cargando canchas...
            </div>
          ) : (
            <>
              <p style={{ color: "#64748b", fontSize: "0.85rem", margin: "0 0 16px" }}>
                {canchas.length} canchas · {horarios.length} horarios en el sistema
              </p>

              {canchasFiltradas.length === 0 ? (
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
                  {canchas.length === 0 ? (
                    <>
                      No hay canchas registradas.{" "}
                      <Link
                        href="/gestion-canchas/canchas"
                        style={{ color: VERDE_OSCURO }}
                      >
                        Crear una cancha
                      </Link>
                    </>
                  ) : (
                    "Ninguna cancha coincide con tu búsqueda."
                  )}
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
                    const cantidad = horariosAsignados(c).length;
                    return (
                      <article
                        key={c.cod_cancha}
                        className="hd-card"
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
                            height: 150,
                            backgroundColor: "#f1f5f9",
                            overflow: "hidden",
                          }}
                        >
                          <FotoCancha
                            key={`${c.cod_cancha}-${c.imagen_url ?? ""}`}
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
                          <div>
                            <h2
                              style={{
                                margin: 0,
                                fontSize: "1.1rem",
                                fontWeight: 700,
                                color: "#0f172a",
                              }}
                            >
                              {c.nombre || `Cancha #${c.cod_cancha}`}
                            </h2>
                            <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>
                              Código #{c.cod_cancha}
                              {c.tipo ? ` · ${c.tipo}` : ""}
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
                              flexWrap: "wrap",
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
                                Horarios
                              </div>
                              {cantidad === 0 ? (
                                <span
                                  style={{
                                    display: "inline-block",
                                    marginTop: 2,
                                    padding: "3px 10px",
                                    borderRadius: 9999,
                                    backgroundColor: "#fef3c7",
                                    color: "#92400e",
                                    fontSize: "0.78rem",
                                    fontWeight: 600,
                                  }}
                                >
                                  Sin horarios asignados
                                </span>
                              ) : (
                                <span
                                  style={{
                                    display: "inline-block",
                                    marginTop: 2,
                                    padding: "3px 10px",
                                    borderRadius: 9999,
                                    backgroundColor: "#d1fae5",
                                    color: "#065f46",
                                    fontSize: "0.78rem",
                                    fontWeight: 600,
                                  }}
                                >
                                  {cantidad} {cantidad === 1 ? "horario" : "horarios"}
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              className="hd-btn-ver"
                              onClick={() => abrirHorariosCancha(c)}
                              style={{
                                padding: "8px 14px",
                                borderRadius: 8,
                                border: "1px solid #bfdbfe",
                                backgroundColor: "#eff6ff",
                                color: "#1d4ed8",
                                cursor: "pointer",
                                fontWeight: 600,
                                fontSize: "0.85rem",
                                whiteSpace: "nowrap",
                              }}
                            >
                              🕐 Ver horarios
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* ===== Ventana: administrar horarios ===== */}
      {mostrarAdmin && (
        <div onClick={() => setMostrarAdmin(false)} style={estiloFondoModal(55)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Administrar horarios"
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: "white",
              borderRadius: 12,
              width: "100%",
              maxWidth: 520,
              maxHeight: "90vh",
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 10px 15px -3px rgba(0,0,0,0.1)",
            }}
          >
            <div style={{ padding: "20px 24px 12px" }}>
              <h2 style={{ margin: 0, fontSize: "1.25rem", color: "#0f172a" }}>
                Administrar horarios
              </h2>
              <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: "0.85rem" }}>
                Horarios que se pueden asignar a las canchas.
              </p>
            </div>

            <div style={{ overflowY: "auto", padding: "0 24px", flex: 1 }}>
              {horarios.length === 0 && (
                <p style={{ color: "#64748b", padding: "16px 0" }}>
                  Todavía no hay horarios. Crea el primero con “Nuevo horario”.
                </p>
              )}

              {horarios.map((h) => (
                <div
                  key={h.cod_horario}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    padding: "12px 14px",
                    marginBottom: 6,
                    border: "1px solid #e2e8f0",
                    borderRadius: 8,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, color: "#1e293b" }}>
                      {rango(h)}
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "#94a3b8" }}>
                      En {canchasConHorario(h)} de {canchas.length} canchas
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      className="hd-btn-editar"
                      onClick={() => abrirModalEditar(h)}
                      style={estiloBotonVerde}
                    >
                      Editar
                    </button>
                    <button
                      className="hd-btn-eliminar"
                      onClick={() => handleEliminar(h)}
                      style={estiloBotonRojo}
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "16px 24px 20px",
                borderTop: "1px solid #f1f5f9",
                marginTop: 8,
              }}
            >
              <button
                type="button"
                onClick={abrirModalCrear}
                style={{ ...estiloBotonVerde, padding: "8px 14px", fontSize: "0.85rem" }}
              >
                + Nuevo horario
              </button>
              <button
                type="button"
                onClick={() => setMostrarAdmin(false)}
                style={estiloCerrar}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== Ventana: crear / editar horario ===== */}
      {mostrarModal && (
        <div style={estiloFondoModal(70)}>
          <div
            style={{
              backgroundColor: "white",
              padding: 24,
              borderRadius: 12,
              width: "100%",
              maxWidth: 420,
              boxShadow: "0 10px 15px -3px rgba(0,0,0,0.1)",
            }}
          >
            <h2 style={{ marginTop: 0, fontSize: "1.25rem", color: "#0f172a" }}>
              {horarioEditando ? "Editar horario" : "Nuevo horario"}
            </h2>
            <p style={{ margin: "0 0 16px", color: "#64748b", fontSize: "0.85rem" }}>
              Los horarios son en horas exactas y el fin debe ser posterior al
              inicio.
            </p>

            <form
              onSubmit={handleSubmit}
              style={{ display: "flex", flexDirection: "column", gap: 12 }}
            >
              <label style={{ display: "grid", gap: 4, fontSize: 13, color: "#475569" }}>
                Hora de inicio
                <select
                  className="hd-campo"
                  value={formData.hora_inicio}
                  onChange={(e) => cambiarInicio(e.target.value)}
                  required
                  style={estiloSelect}
                >
                  <option value="">Selecciona...</option>
                  {opcionesInicio.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: "grid", gap: 4, fontSize: 13, color: "#475569" }}>
                Hora de fin
                <select
                  className="hd-campo"
                  value={formData.hora_fin}
                  onChange={(e) => cambiarFin(e.target.value)}
                  required
                  disabled={!formData.hora_inicio}
                  style={estiloSelect}
                >
                  <option value="">
                    {formData.hora_inicio
                      ? "Selecciona..."
                      : "Primero elige el inicio"}
                  </option>
                  {opcionesFin.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </label>

              {errorForm && (
                <div
                  role="alert"
                  style={{
                    backgroundColor: "#fef2f2",
                    color: "#991b1b",
                    padding: "10px 12px",
                    borderRadius: 8,
                    border: "1px solid #fecaca",
                    fontSize: "0.85rem",
                  }}
                >
                  ⚠️ {errorForm}
                </div>
              )}

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 8,
                  marginTop: 8,
                }}
              >
                <button
                  type="button"
                  onClick={() => setMostrarModal(false)}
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
                    ...estiloCerrar,
                    cursor: guardando ? "wait" : "pointer",
                    opacity: guardando ? 0.7 : 1,
                  }}
                >
                  {guardando ? "Guardando..." : "Guardar horario"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===== Ventana: horarios de una cancha ===== */}
      {canchaAsignando && (
        <div onClick={() => setCanchaAsignando(null)} style={estiloFondoModal(60)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Horarios de ${canchaAsignando.nombre}`}
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: "white",
              borderRadius: 12,
              width: "100%",
              maxWidth: 540,
              maxHeight: "90vh",
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 10px 15px -3px rgba(0,0,0,0.1)",
            }}
          >
            <div style={{ padding: "20px 24px 12px" }}>
              <h2 style={{ margin: 0, fontSize: "1.25rem", color: "#0f172a" }}>
                Horarios de{" "}
                {canchaAsignando.nombre || `cancha #${canchaAsignando.cod_cancha}`}
              </h2>
              <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: "0.85rem" }}>
                <strong style={{ color: "#166534" }}>
                  {horariosAsignados(canchaAsignando).length} de {horarios.length}
                </strong>{" "}
                horarios seleccionados. Los cambios se guardan al instante.
              </p>
            </div>

            {horarios.length > 1 && (
              <div style={{ display: "flex", gap: 8, padding: "0 24px 12px" }}>
                <button
                  type="button"
                  disabled={guardandoTodos}
                  onClick={() => cambiarTodos(canchaAsignando, true)}
                  style={estiloBotonVerde}
                >
                  Seleccionar todos
                </button>
                <button
                  type="button"
                  disabled={guardandoTodos}
                  onClick={() => cambiarTodos(canchaAsignando, false)}
                  style={estiloBotonRojo}
                >
                  Quitar todos
                </button>
              </div>
            )}

            {errorAsignar && (
              <div
                style={{
                  margin: "0 24px 12px",
                  backgroundColor: "#fef2f2",
                  color: "#991b1b",
                  padding: "10px 12px",
                  borderRadius: 8,
                  border: "1px solid #fecaca",
                  fontSize: "0.85rem",
                }}
              >
                ⚠️ {errorAsignar}
              </div>
            )}

            <div style={{ overflowY: "auto", padding: "0 24px", flex: 1 }}>
              {horarios.length === 0 && (
                <p style={{ color: "#64748b", padding: "16px 0" }}>
                  Todavía no hay horarios. Crea uno con “Nuevo Horario” y vuelve a
                  abrir esta ventana.
                </p>
              )}

              {franjas.map((f) => (
                <div key={f.titulo} style={{ marginBottom: 14 }}>
                  <div
                    style={{
                      fontSize: "0.85rem",
                      fontWeight: 600,
                      color: "#475569",
                      margin: "4px 0 8px",
                    }}
                  >
                    {f.titulo}
                  </div>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
                      gap: 8,
                    }}
                  >
                    {f.items.map((h) => {
                      const k = clave(canchaAsignando.cod_cancha, h.cod_horario);
                      const marcado = asignaciones.has(k);
                      return (
                        <label
                          key={h.cod_horario}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            padding: "10px 12px",
                            borderRadius: 8,
                            border: `1px solid ${marcado ? "#86c9a3" : "#e2e8f0"}`,
                            backgroundColor: marcado ? "#f0fdf4" : "white",
                            cursor: "pointer",
                            opacity: pendientes.has(k) ? 0.6 : 1,
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={marcado}
                            disabled={pendientes.has(k) || guardandoTodos}
                            onChange={() => alternar(canchaAsignando, h)}
                            style={{ width: 18, height: 18, accentColor: "#059669" }}
                          />
                          <span
                            style={{
                              fontWeight: 600,
                              color: marcado ? "#166534" : "#1e293b",
                              fontSize: "0.9rem",
                            }}
                          >
                            {rango(h)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                padding: "16px 24px 20px",
                borderTop: "1px solid #f1f5f9",
                marginTop: 8,
              }}
            >
              <button
                type="button"
                onClick={() => setCanchaAsignando(null)}
                style={estiloCerrar}
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}