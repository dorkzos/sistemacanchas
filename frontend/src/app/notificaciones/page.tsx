"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { NotificacionesService } from "@/services/api";

type Notificacion = { id_notificacion: number; tipo?: string; mensaje?: string; leida?: boolean; created_at?: string };

export default function NotificacionesPage() {
  const router = useRouter();
  const [items, setItems] = useState<Notificacion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function cargar() {
    try { setLoading(true); setError(""); setItems(await NotificacionesService.listar<Notificacion>()); }
    catch (err: unknown) { setError(err instanceof Error ? err.message : "No se pudieron cargar las notificaciones."); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    const token = window.localStorage.getItem("access_token") ?? window.localStorage.getItem("token");
    if (!token) { router.replace("/login"); return; }
    cargar();
  }, [router]);

  async function marcar(id: number) {
    try { await NotificacionesService.marcarLeida(id); await cargar(); }
    catch (err: unknown) { setError(err instanceof Error ? err.message : "No se pudo actualizar la notificación."); }
  }

  return <main style={{ minHeight: "100vh", background: "#f8fafc" }}><header style={{ background: "#198754", color: "white", padding: "16px 32px", fontWeight: 700 }}>Sistema de Reservas</header><div style={{ maxWidth: 1180, margin: "0 auto", padding: "32px" }}><Link href="/portal" style={{ color: "#146c43", textDecoration: "none" }}>← Volver al portal</Link><h1 style={{ color: "#173525", margin: "20px 0 5px" }}>Mis notificaciones</h1><p style={{ color: "#64748b", marginTop: 0 }}>Avisos de reservas, pagos, eventos y cambios importantes.</p>{error && <div role="alert" style={{ background: "#fff1f2", border: "1px solid #fecdd3", color: "#9f1239", padding: "12px 16px", borderRadius: 8, margin: "18px 0" }}>⚠️ {error}</div>}{loading ? <div style={{ background: "white", padding: 24, borderRadius: 10, color: "#64748b" }}>Cargando notificaciones...</div> : <div style={{ display: "grid", gap: 12 }}>{items.map((item) => <article key={item.id_notificacion} style={{ background: item.leida ? "white" : "#ecfdf5", border: "1px solid #d8eee0", borderRadius: 10, padding: 18, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 18 }}><div><strong style={{ color: "#14532d" }}>{item.tipo ?? "Aviso"}</strong><p style={{ color: "#334155", margin: "8px 0" }}>{item.mensaje ?? "—"}</p><small style={{ color: "#64748b" }}>{item.created_at ? new Date(item.created_at).toLocaleString("es-BO") : "—"}</small></div>{!item.leida && <button onClick={() => marcar(item.id_notificacion)} style={{ whiteSpace: "nowrap", background: "#198754", color: "white", border: 0, borderRadius: 7, padding: "9px 12px", fontWeight: 700 }}>Marcar como leída</button>}</article>)}{items.length === 0 && <div style={{ background: "white", borderRadius: 10, padding: 28, textAlign: "center", color: "#64748b" }}>No tienes notificaciones.</div>}</div>}</div></main>;
}
