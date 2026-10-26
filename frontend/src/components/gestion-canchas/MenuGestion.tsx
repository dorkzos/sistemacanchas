"use client";

import Link from "next/link";
import { CalendarClock, Clock3, LayoutGrid, ArrowRight } from "lucide-react";

const opciones = [
  { href: "/gestion-canchas/canchas", titulo: "Gestión de canchas", texto: "Crea, actualiza y controla el estado de los espacios deportivos.", Icono: LayoutGrid },
  { href: "/gestion-canchas/horarios", titulo: "Horarios de atención", texto: "Define las franjas horarias que se podrán asignar a las canchas.", Icono: Clock3 },
  { href: "/gestion-canchas/disponibilidad", titulo: "Disponibilidad", texto: "Asigna los horarios configurados a cada cancha del catálogo.", Icono: CalendarClock },
];

export default function MenuGestion() {
  return <main style={{ minHeight: "calc(100vh - 68px)", background: "#f6f8fc", padding: "34px clamp(16px,4vw,42px)" }}>
    <section style={{ maxWidth: 1180, margin: "0 auto" }}>
      <span style={{ color: "#1a7a4c", fontSize: 11, fontWeight: 800, letterSpacing: ".09em" }}>ADMINISTRACIÓN DE ESPACIOS</span>
      <h1 style={{ margin: "6px 0 8px", color: "#0f172a", letterSpacing: "-.025em" }}>Gestión de canchas</h1>
      <p style={{ maxWidth: 680, color: "#64748b", lineHeight: 1.55 }}>Configura los espacios, sus horarios y la disponibilidad que verá el cliente al crear una reserva.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(250px,1fr))", gap: 16, marginTop: 28 }}>
        {opciones.map(({ href, titulo, texto, Icono }) => <Link key={href} href={href} style={{ minHeight: 190, display: "flex", flexDirection: "column", padding: 22, border: "1px solid #e2e8f0", borderRadius: 15, background: "white", boxShadow: "0 1px 3px rgba(15,23,42,.05)" }}>
          <span style={{ width: 48, height: 48, display: "grid", placeItems: "center", borderRadius: 13, color: "#087143", background: "#e8f7ee" }}><Icono size={24}/></span>
          <strong style={{ marginTop: 18, color: "#0f172a", fontSize: 18 }}>{titulo}</strong>
          <span style={{ marginTop: 7, color: "#64748b", fontSize: 14, lineHeight: 1.5 }}>{texto}</span>
          <span style={{ display: "flex", alignItems: "center", gap: 7, marginTop: "auto", paddingTop: 16, color: "#1a7a4c", fontSize: 13, fontWeight: 750 }}>Abrir módulo <ArrowRight size={16}/></span>
        </Link>)}
      </div>
    </section>
  </main>;
}
