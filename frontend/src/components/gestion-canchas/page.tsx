
import Link from "next/link";
import MenuGestion from "@/components/gestion-canchas/MenuGestion";

export default function GestionCanchasPage() {
  return (
    <main className="bg-light min-vh-100">
      <nav className="navbar navbar-dark bg-primary">
        <div className="container">
          <span className="navbar-brand fw-bold">
            Sistema de Reservas
          </span>
        </div>
      </nav>

      <div className="container py-5">
        <div className="mb-4">
          <Link href="/" className="text-decoration-none">
            ← Volver al inicio
          </Link>
        </div>

        <h1 className="h3 fw-bold mb-2">
          Gestión de Canchas
        </h1>

        <p className="text-muted mb-4">
          Selecciona el módulo que deseas administrar.
        </p>

        <div className="col-md-6">
          <MenuGestion />
        </div>
      </div>
    </main>
  );
}