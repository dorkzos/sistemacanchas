"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthService } from "@/services/api";

type Usuario = { nombres?: string; correo?: string; rol?: string };
const links = [
  ["CLIENTE", [["Mi perfil", "/perfil"], ["Canchas", "/catalogo-canchas"], ["Mis reservas", "/reservas"], ["Mis pagos", "/pagos"], ["Notificaciones", "/notificaciones"]]],
  ["EMPLEADO", [["Mi perfil", "/perfil"], ["Directorio de clientes", "/directorio-clientes"], ["Canchas", "/catalogo-canchas"], ["Reservas", "/reservas"], ["Eventos", "/eventos"], ["Reportes", "/reportes"], ["Notificaciones", "/notificaciones"]]],
  ["ADMINISTRADOR", [["Mi perfil", "/perfil"], ["Usuarios", "/usuarios"], ["Canchas", "/gestion-canchas"], ["Reservas", "/reservas"], ["Pagos", "/pagos"], ["Eventos", "/eventos"], ["Reportes", "/reportes"], ["Analítica", "/analitica"], ["Notificaciones", "/notificaciones"]]],
] as const;

export default function PortalPage() {
  const router = useRouter();
  const [usuario, setUsuario] = useState<Usuario | null>(null);

  useEffect(() => {
    const raw = window.localStorage.getItem("usuario");
    const token = window.localStorage.getItem("access_token") ?? window.localStorage.getItem("token");
    if (!raw || !token) {
      router.replace("/login");
      return;
    }
    try {
      const parsed = JSON.parse(raw) as Usuario;
      if (parsed && typeof parsed === "object") setUsuario(parsed);
    } catch {
      // Una sesión dañada no debe romper el portal completo.
      window.localStorage.removeItem("usuario");
      window.localStorage.removeItem("access_token");
      router.replace("/login");
    }
  }, [router]);

  if (!usuario) {
    return <main style={{ minHeight: "100vh", background: "#f0fdf4", display: "grid", placeItems: "center", color: "#14532d" }}>Validando sesión...</main>;
  }

  const rol = typeof usuario?.rol === "string" && usuario.rol ? usuario.rol : "CLIENTE";
  const menu = links.find(([key]) => key === rol)?.[1] ?? links[0][1];

  return (
    <main style={{ minHeight: "100vh", background: "#f0fdf4" }}>
      <header style={{ background: "#198754", color: "white", padding: "16px 32px", display: "flex", justifyContent: "space-between" }}>
        <strong>Sistema de Reservas</strong>
        <button onClick={() => { AuthService.cerrarSesion(); router.push("/"); }} style={{ background: "transparent", color: "white", border: "1px solid white", borderRadius: 6, padding: "6px 12px" }}>Cerrar sesión</button>
      </header>
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "36px 24px" }}>
        <h1 style={{ color: "#14532d" }}>Portal de {rol.toLowerCase()}</h1>
        <p style={{ color: "#64748b" }}>Bienvenido{usuario?.nombres ? `, ${usuario.nombres}` : ""}. Selecciona una función disponible para tu rol.</p>
        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 16, marginTop: 26 }}>
          {menu.map(([label, href]) => <Link key={href} href={href} style={{ background: "white", border: "1px solid #b7d7c4", borderRadius: 10, padding: 20, color: "#146c43", fontWeight: 700, textDecoration: "none", boxShadow: "0 1px 3px rgba(0,0,0,.05)" }}>{label}<span style={{ display: "block", color: "#94a3b8", fontSize: 13, marginTop: 8 }}>Abrir módulo →</span></Link>)}
        </section>
      </div>
    </main>
  );
}