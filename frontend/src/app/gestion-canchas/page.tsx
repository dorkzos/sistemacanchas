import Link from "next/link";

const modulos = [
  {
    href: "/gestion-canchas/canchas",
    icono: "🏟️",
    titulo: "Canchas",
    descripcion: "Crea, edita y elimina las canchas deportivas.",
  },
  {
    href: "/gestion-canchas/horarios",
    icono: "🕐",
    titulo: "Horarios",
    descripcion: "Define los horarios que se pueden reservar.",
  },
  {
    href: "/gestion-canchas/disponibilidad",
    icono: "📅",
    titulo: "Disponibilidad",
    descripcion: "Asigna horarios disponibles a cada cancha.",
  },
  {
    href: "/analitica",
    icono: "📊",
    titulo: "Analítica de Datos",
    descripcion: "Consulta indicadores y predicciones del negocio.",
  },
];

export default function GestionCanchasPage() {
  return (
    <main className="bg-light min-vh-100">
      <nav className="navbar navbar-dark bg-success shadow-sm">
        <div className="container">
          <span className="navbar-brand fw-bold">⚽ Sistema de Reservas</span>
        </div>
      </nav>

      <section className="bg-success bg-opacity-10 border-bottom">
        <div className="container py-5">
          <Link href="/" className="text-decoration-none small text-success">
            ← Volver al inicio
          </Link>
          <h1 className="display-6 fw-bold mt-3 mb-2">Gestión de Canchas</h1>
          <p className="lead text-muted mb-0">
            Selecciona el módulo que deseas administrar.
          </p>
        </div>
      </section>

      <div className="container py-5">
        <div className="row g-4">
          {modulos.map((m) => (
            <div className="col-12 col-md-6" key={m.href}>
              <Link
                href={m.href}
                className="card h-100 border-0 shadow-sm text-decoration-none text-dark"
              >
                <div className="card-body p-4 d-flex align-items-start gap-3">
                  <div
                    className="bg-success bg-opacity-10 rounded-3 d-flex align-items-center justify-content-center flex-shrink-0"
                    style={{ width: 64, height: 64, fontSize: 32 }}
                  >
                    {m.icono}
                  </div>
                  <div className="flex-grow-1">
                    <h2 className="h5 fw-bold mb-1">{m.titulo}</h2>
                    <p className="text-muted mb-2">{m.descripcion}</p>
                    <span className="text-success fw-semibold small">
                      Abrir  →
                    </span>
                  </div>
                </div>
              </Link>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}