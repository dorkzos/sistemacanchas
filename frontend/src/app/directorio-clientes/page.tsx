"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UsuariosService } from "@/services/api";

type Cliente = {
  id: string;
  nombres?: string;
  apellido_paterno?: string;
  apellido_materno?: string;
  correo?: string;
  celular?: string;
};
type Contacto = Pick<Cliente, "nombres" | "apellido_paterno" | "apellido_materno" | "correo" | "celular">;

const campos: Array<[keyof Contacto, string, string]> = [
  ["nombres", "Nombres", "text"],
  ["apellido_paterno", "Apellido paterno", "text"],
  ["apellido_materno", "Apellido materno", "text"],
  ["correo", "Correo electrónico", "email"],
  ["celular", "Celular", "tel"],
];
const inputStyle = {
  display: "block",
  width: "100%",
  padding: "10px 12px",
  marginTop: 5,
  border: "1px solid #b7d7c4",
  borderRadius: 7,
  background: "white",
  color: "#173525",
} as const;
const buttonStyle = { border: 0, borderRadius: 7, padding: "10px 14px", fontWeight: 650, cursor: "pointer" } as const;

export default function DirectorioClientesPage() {
  const router = useRouter();
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [search, setSearch] = useState("");
  const [searchApplied, setSearchApplied] = useState("");
  const [editing, setEditing] = useState<Cliente | null>(null);
  const [contacto, setContacto] = useState<Contacto>({ nombres: "", apellido_paterno: "", apellido_materno: "", correo: "", celular: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function cargar(termino = "") {
    setLoading(true);
    setError("");
    try {
      setClientes(await UsuariosService.directorioClientes<Cliente>(termino));
      setSearchApplied(termino);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo cargar el directorio.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const token = window.localStorage.getItem("access_token") ?? window.localStorage.getItem("token");
    const raw = window.localStorage.getItem("usuario");
    if (!token || !raw) {
      router.replace("/login");
      return;
    }
    try {
      const usuario = JSON.parse(raw) as { rol?: string };
      if (usuario.rol !== "EMPLEADO") {
        router.replace("/portal");
        return;
      }
      void cargar();
    } catch {
      window.localStorage.removeItem("usuario");
      window.localStorage.removeItem("access_token");
      router.replace("/login");
    }
  }, [router]);

  function comenzarEdicion(cliente: Cliente) {
    setEditing(cliente);
    setMessage("");
    setError("");
    setContacto({
      nombres: cliente.nombres ?? "",
      apellido_paterno: cliente.apellido_paterno ?? "",
      apellido_materno: cliente.apellido_materno ?? "",
      correo: cliente.correo ?? "",
      celular: cliente.celular ?? "",
    });
  }

  async function buscar(event: FormEvent) {
    event.preventDefault();
    await cargar(search.trim());
  }

  async function guardar(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await UsuariosService.actualizarContactoCliente(editing.id, contacto as Record<string, unknown>);
      setEditing(null);
      setMessage("Los datos de contacto del cliente se actualizaron.");
      await cargar(searchApplied);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudieron guardar los cambios.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main style={{ minHeight: "100vh", background: "#f3faf5", color: "#173525" }}>
      <header style={{ background: "#198754", color: "white", padding: "16px 32px", fontWeight: 700 }}>Sistema de Gestión de Canchas</header>
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "30px 24px" }}>
        <Link href="/portal" style={{ color: "#146c43", textDecoration: "none" }}>← Volver al portal</Link>
        <h1 style={{ margin: "18px 0 5px" }}>Directorio de clientes</h1>
        <p style={{ marginTop: 0, color: "#64748b" }}>Consulta y actualiza los datos de contacto. El directorio solo incluye cuentas con rol Cliente.</p>
        {error && <div role="alert" style={{ margin: "16px 0", padding: 12, border: "1px solid #fecaca", borderRadius: 8, background: "#fff1f2", color: "#9f1239" }}>{error}</div>}
        {message && <div role="status" style={{ margin: "16px 0", padding: 12, border: "1px solid #bbf7d0", borderRadius: 8, background: "#ecfdf5", color: "#166534" }}>{message}</div>}

        <form onSubmit={buscar} style={{ display: "flex", flexWrap: "wrap", alignItems: "end", gap: 10, margin: "22px 0", padding: 18, border: "1px solid #d8eee0", borderRadius: 10, background: "white" }}>
          <label style={{ flex: "1 1 280px", color: "#365b47", fontSize: 13 }}>
            Buscar por nombre, correo o celular
            <input value={search} maxLength={80} onChange={(event) => setSearch(event.target.value)} style={inputStyle} />
          </label>
          <button type="submit" disabled={loading} style={{ ...buttonStyle, background: "#198754", color: "white", opacity: loading ? 0.7 : 1 }}>Buscar</button>
          <button type="button" disabled={loading && !searchApplied} onClick={() => { setSearch(""); void cargar(); }} style={{ ...buttonStyle, border: "1px solid #cbd5e1", background: "white", color: "#365b47" }}>Limpiar</button>
        </form>

        {editing && (
          <section aria-labelledby="edit-client-title" style={{ marginBottom: 22, padding: 20, border: "1px solid #d8eee0", borderRadius: 10, background: "white" }}>
            <h2 id="edit-client-title" style={{ margin: "0 0 16px", fontSize: 18 }}>Editar contacto de {[editing.nombres, editing.apellido_paterno].filter(Boolean).join(" ") || "cliente"}</h2>
            <form onSubmit={guardar} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", alignItems: "end", gap: 14 }}>
              {campos.map(([name, label, type]) => (
                <label key={name} style={{ color: "#365b47", fontSize: 13 }}>
                  {label}
                  <input type={type} value={contacto[name] ?? ""} maxLength={name === "correo" ? 150 : 100} required onChange={(event) => setContacto({ ...contacto, [name]: event.target.value })} style={inputStyle} />
                </label>
              ))}
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" onClick={() => setEditing(null)} style={{ ...buttonStyle, border: "1px solid #cbd5e1", background: "white", color: "#365b47" }}>Cancelar</button>
                <button type="submit" disabled={saving} style={{ ...buttonStyle, background: saving ? "#94a3b8" : "#198754", color: "white" }}>{saving ? "Guardando…" : "Guardar cambios"}</button>
              </div>
            </form>
          </section>
        )}

        <div style={{ overflowX: "auto", border: "1px solid #d8eee0", borderRadius: 10, background: "white" }}>
          {loading ? <p role="status" style={{ padding: 24, color: "#64748b" }}>Cargando clientes…</p> : (
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 700, textAlign: "left" }}>
              <thead style={{ background: "#eaf6ee", color: "#14532d" }}>
                <tr>{["Nombre", "Correo", "Celular", "Acción"].map((label) => <th key={label} scope="col" style={{ padding: "12px 14px" }}>{label}</th>)}</tr>
              </thead>
              <tbody>
                {clientes.map((cliente) => <tr key={cliente.id} style={{ borderTop: "1px solid #e2e8f0" }}>
                  <td style={{ padding: "12px 14px" }}>{[cliente.nombres, cliente.apellido_paterno, cliente.apellido_materno].filter(Boolean).join(" ") || "—"}</td>
                  <td style={{ padding: "12px 14px" }}>{cliente.correo ?? "—"}</td>
                  <td style={{ padding: "12px 14px" }}>{cliente.celular ?? "—"}</td>
                  <td style={{ padding: "12px 14px" }}><button type="button" onClick={() => comenzarEdicion(cliente)} style={{ ...buttonStyle, background: "#eaf6ee", color: "#146c43" }}>Editar contacto</button></td>
                </tr>)}
                {clientes.length === 0 && <tr><td colSpan={4} style={{ padding: 26, textAlign: "center", color: "#64748b" }}>{searchApplied ? "No se encontraron clientes para esa búsqueda." : "No hay clientes disponibles."}</td></tr>}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </main>
  );
}
