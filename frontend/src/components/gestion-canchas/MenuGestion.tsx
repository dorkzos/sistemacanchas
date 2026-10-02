"use client";

import Link from "next/link";

export default function MenuGestion() {
  return (
    <div className="container py-4">
      <h1 className="mb-4">Gestión de Canchas</h1>

      <div className="row g-3">

        {/* CANCHAS */}
        <div className="col-md-4">
          <div className="card h-100 shadow-sm">
            <div className="card-body">
              <h5 className="card-title">
                Gestión de Canchas
              </h5>

              <p className="card-text">
                Crear, modificar y eliminar las canchas
                deportivas.
              </p>

              <Link
                href="/gestion-canchas/canchas"
                className="btn btn-primary"
              >
                Administrar Canchas
              </Link>
            </div>
          </div>
        </div>

        {/* HORARIOS */}
        <div className="col-md-4">
          <div className="card h-100 shadow-sm">
            <div className="card-body">
              <h5 className="card-title">
                Gestión de Horarios
              </h5>

              <p className="card-text">
                Crear, modificar y eliminar los horarios
                disponibles.
              </p>

              <Link
                href="/gestion-canchas/horarios"
                className="btn btn-primary"
              >
                Administrar Horarios
              </Link>
            </div>
          </div>
        </div>

        {/* DISPONIBILIDAD */}
        <div className="col-md-4">
          <div className="card h-100 shadow-sm">
            <div className="card-body">
              <h5 className="card-title">
                Gestión de Disponibilidad
              </h5>

              <p className="card-text">
                Asignar horarios disponibles a cada cancha.
              </p>

              <Link
                href="/gestion-canchas/disponibilidad"
                className="btn btn-primary"
              >
                Administrar Disponibilidad
              </Link>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}