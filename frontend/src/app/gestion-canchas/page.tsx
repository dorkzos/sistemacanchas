import Link from "next/link";

export default function GestionCanchasPage() {
  return (
    <main className="bg-light min-vh-100">
      <nav className="navbar navbar-dark bg-success">
        <div className="container">
          <span className="navbar-brand fw-bold">
            Sistema de Reservas
          </span>
        </div>
      </nav>

      <div className="container py-5">
        <Link href="/" className="text-decoration-none">
          ← Volver al inicio
        </Link>

        <h1 className="h3 fw-bold mt-4">
          Gestión de Canchas
        </h1>

        <p className="text-muted">
          Selecciona el módulo que deseas administrar.
        </p>

        <div className="card shadow-sm border-0 col-md-6 mt-4">
          <div className="card-header bg-success text-white">
            <h5 className="mb-0">
              Gestión de Canchas
            </h5>
          </div>

          <div className="card-body d-grid gap-3">

            {/* CANCHAS */}
            <Link
              href="/gestion-canchas/canchas"
              className="btn btn-outline-success"
            >
              🏟️ CRUD de Canchas
            </Link>

            {/* HORARIOS */}
            <Link
              href="/gestion-canchas/horarios"
              className="btn btn-outline-success"
            >
              🕐 CRUD de Horarios
            </Link>

            {/* DISPONIBILIDAD */}
            <Link
              href="/gestion-canchas/disponibilidad"
              className="btn btn-outline-success"
            >
              📅 Gestión de Disponibilidad
            </Link>

            <Link
              href="/analitica"
              className="btn btn-outline-success"
            >
              📊 Analítica de Datos
            </Link>

          </div>
        </div>
      </div>
    </main>
  );
}
