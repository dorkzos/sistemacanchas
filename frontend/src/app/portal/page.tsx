"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BarChart3, Bell, CalendarDays, CircleUserRound, CreditCard, FileText, LayoutGrid, Trophy, Users, ArrowRight } from "lucide-react";
import styles from "./portal.module.css";

type Usuario = { nombres?: string; correo?: string; rol?: string };
const modules = {
  CLIENTE: [
    ["Explorar canchas", "/catalogo-canchas", "Consulta espacios y precios disponibles.", LayoutGrid],
    ["Mis reservas", "/reservas", "Reserva, consulta horarios y sube comprobantes.", CalendarDays],
    ["Mis pagos", "/pagos", "Revisa saldos, estados e historial de pagos.", CreditCard],
    ["Notificaciones", "/notificaciones", "Mantente al día con el estado de tus gestiones.", Bell],
    ["Mi perfil", "/perfil", "Actualiza tus datos personales y de contacto.", CircleUserRound],
  ],
  EMPLEADO: [
    ["Directorio de clientes", "/directorio-clientes", "Consulta y actualiza información de contacto.", Users],
    ["Reservas", "/reservas", "Gestiona las reservas registradas en el sistema.", CalendarDays],
    ["Canchas", "/catalogo-canchas", "Consulta el catálogo y el estado de las canchas.", LayoutGrid],
    ["Eventos", "/eventos", "Administra actividades y eventos deportivos.", Trophy],
    ["Reportes", "/reportes", "Consulta información consolidada del sistema.", FileText],
    ["Notificaciones", "/notificaciones", "Revisa avisos operativos y actualizaciones.", Bell],
  ],
  ADMINISTRADOR: [
    ["Usuarios", "/usuarios", "Gestiona cuentas, roles y estados de acceso.", Users],
    ["Gestión de canchas", "/gestion-canchas", "Administra canchas, horarios y disponibilidad.", LayoutGrid],
    ["Reservas", "/reservas", "Supervisa reservas y su ciclo operativo.", CalendarDays],
    ["Pagos", "/pagos", "Verifica comprobantes y consulta transacciones.", CreditCard],
    ["Eventos", "/eventos", "Organiza eventos y actividades deportivas.", Trophy],
    ["Analítica", "/analitica", "Revisa tendencias e indicadores del sistema.", BarChart3],
    ["Reportes", "/reportes", "Accede a reportes operativos consolidados.", FileText],
    ["Notificaciones", "/notificaciones", "Consulta los avisos más recientes.", Bell],
  ],
} as const;

export default function PortalPage() {
  const router = useRouter();
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  useEffect(() => {
    const raw = localStorage.getItem("usuario");
    const token = localStorage.getItem("access_token") ?? localStorage.getItem("token");
    if (!raw || !token) { router.replace("/login"); return; }
    try { setUsuario(JSON.parse(raw) as Usuario); } catch { router.replace("/login"); }
  }, [router]);
  if (!usuario) return <main className={styles.loading}>Preparando tu espacio…</main>;
  const role = (usuario.rol?.toUpperCase() || "CLIENTE") as keyof typeof modules;
  const items = modules[role] || modules.CLIENTE;
  return <main className={styles.page}>
    <section className={styles.hero}>
      <span className={styles.eyebrow}>TU CENTRO DE OPERACIONES</span>
      <h1>¡Hola{usuario.nombres ? `, ${usuario.nombres}` : ""}!</h1>
      <p>{role === "CLIENTE" ? "Encuentra una cancha, organiza tu próximo partido y consulta tus pagos." : role === "EMPLEADO" ? "Gestiona la atención diaria y acompaña a los clientes desde un solo lugar." : "Supervisa la operación completa del sistema de reservas de canchas."}</p>
      <div className={styles.heroActions}><Link href={role === "ADMINISTRADOR" ? "/analitica" : role === "EMPLEADO" ? "/directorio-clientes" : "/reservas"}>{role === "CLIENTE" ? "Nueva reserva" : role === "EMPLEADO" ? "Ver clientes" : "Ver analítica"}<ArrowRight size={18}/></Link><Link href="/notificaciones" className={styles.secondary}>Ver notificaciones</Link></div>
    </section>
    <section className={styles.heading}><div><span>Accesos del perfil</span><h2>¿Qué necesitas gestionar?</h2></div><p>Funciones disponibles para tu rol de {role.toLowerCase()}.</p></section>
    <section className={styles.grid}>{items.map(([label, href, description, Icon]) => <Link href={href} key={href} className={styles.module}><span className={styles.icon}><Icon size={23}/></span><span className={styles.moduleBody}><strong>{label}</strong><small>{description}</small></span><ArrowRight className={styles.arrow} size={19}/></Link>)}</section>
  </main>;
}
