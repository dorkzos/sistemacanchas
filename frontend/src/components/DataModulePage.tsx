"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BackendService } from "@/services/api";

type Column = { key: string; label: string };

type Props = {
  title: string;
  description: string;
  endpoint: string;
  columns: Column[];
  emptyMessage?: string;
  endpointByRole?: Record<string, string>;
};

function valueAt(row: Record<string, unknown>, key: string) {
  const value = key.split(".").reduce<unknown>((current, part) => (current as Record<string, unknown> | null)?.[part], row);
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function asRows(data: unknown): Record<string, unknown>[] {
  const values = Array.isArray(data) ? data : data ? [data] : [];
  return values.filter((value): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value));
}

export default function DataModulePage({ title, description, endpoint, columns, emptyMessage = "No hay registros disponibles.", endpointByRole = {} }: Props) {
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [role, setRole] = useState("CLIENTE");

  const activeEndpoint = endpointByRole[role] ?? endpoint;

  useEffect(() => {
    if (typeof window !== "undefined") {
      const raw = window.localStorage.getItem("usuario");
      try {
        const current = raw ? JSON.parse(raw) as { rol?: string } : null;
        if (current?.rol) setRole(current.rol);
      } catch {
        window.localStorage.removeItem("usuario");
      }
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    BackendService.get<unknown>(activeEndpoint, `No se pudo cargar ${title.toLowerCase()}`)
      .then((data) => setRows(asRows(data)))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "No se pudo conectar con la API."))
      .finally(() => setLoading(false));
  }, [activeEndpoint, title]);

  return (
    <main style={{ minHeight: "100vh", background: "#f8fafc" }}>
      <header style={{ background: "#198754", color: "white", padding: "16px 32px", fontWeight: 700, fontSize: "1.2rem" }}>Sistema de Reservas</header>
      <div style={{ maxWidth: 1180, margin: "0 auto", padding: "32px" }}>
        <Link href="/portal" style={{ color: "#146c43", textDecoration: "none" }}>← Volver al portal</Link>
        <h1 style={{ color: "#173525", margin: "20px 0 5px" }}>{title}</h1>
        <p style={{ color: "#64748b", marginTop: 0 }}>{description}</p>
        {error && <div role="alert" style={{ background: "#fff1f2", border: "1px solid #fecdd3", color: "#9f1239", padding: "12px 16px", borderRadius: 8, margin: "18px 0" }}>⚠️ {error}</div>}
        {loading ? <div style={{ background: "white", padding: 24, borderRadius: 10, color: "#64748b" }}>Cargando información...</div> : <div style={{ background: "white", borderRadius: 10, overflowX: "auto", boxShadow: "0 1px 3px rgba(0,0,0,.06)" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr style={{ background: "#eaf6ee", textAlign: "left" }}>{columns.map((column) => <th key={column.key} style={{ padding: "13px 15px", color: "#14532d", whiteSpace: "nowrap" }}>{column.label}</th>)}</tr></thead>
            <tbody>{rows.map((row, index) => <tr key={String(row.id ?? row.id_reserva ?? row.id_pago ?? row.id_evento ?? index)} style={{ borderTop: "1px solid #e2e8f0" }}>{columns.map((column) => <td key={column.key} style={{ padding: "13px 15px", color: "#334155" }}>{valueAt(row, column.key)}</td>)}</tr>)}{rows.length === 0 && <tr><td colSpan={columns.length} style={{ padding: 28, textAlign: "center", color: "#64748b" }}>{emptyMessage}</td></tr>}</tbody>
          </table>
        </div>}
      </div>
    </main>
  );
}
