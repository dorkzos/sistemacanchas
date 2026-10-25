"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UsuariosService } from "@/services/api";

type Rol = "ADMINISTRADOR" | "EMPLEADO" | "CLIENTE";
type Usuario = {
  id: string;
  nombres?: string;
  apellido_paterno?: string;
  apellido_materno?: string;
  fecha_nacimiento?: string;
  correo?: string;
  celular?: string;
  rol?: Rol;
  estado?: string;
  /** Fecha/hora en que el usuario fue eliminado (soft delete). */
  deleted_at?: string | null;
};
type FormularioUsuario = {
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string;
  fecha_nacimiento: string;
  correo: string;
  celular: string;
  password: string;
  rol: Rol;
};

const formularioVacio: FormularioUsuario = {
  nombres: "",
  apellido_paterno: "",
  apellido_materno: "",
  fecha_nacimiento: "",
  correo: "",
  celular: "",
  password: "",
  rol: "EMPLEADO",
};
const campos: Array<[keyof Omit<FormularioUsuario, "password" | "rol">, string, string]> = [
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
  color: "#173525",
  background: "white",
} as const;
const buttonStyle = {
  border: 0,
  borderRadius: 7,
  padding: "9px 12px",
  fontWeight: 650,
  cursor: "pointer",
} as const;

export default function UsuariosPage() {
  const router = useRouter();
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [actorId, setActorId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormularioUsuario>(formularioVacio);
  const [mostrarEliminados, setMostrarEliminados] = useState(false);

  async function cargar() {
    try {
      setLoading(true);
      setError("");
      setUsuarios(
      mostrarEliminados
        ? await UsuariosService.listarEliminados<Usuario>()
        : await UsuariosService.listar<Usuario>(),
    );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo cargar la gestión de usuarios.");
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
      const usuario = JSON.parse(raw) as { id?: string; rol?: string };
      if (usuario.rol !== "ADMINISTRADOR") {
        router.replace("/portal");
        return;
      }
      setActorId(usuario.id ?? "");
      void cargar();
    } catch {
      window.localStorage.removeItem("usuario");
      window.localStorage.removeItem("access_token");
      router.replace("/login");
    }
  }, [router]);

  function editar(usuario: Usuario) {
    setError("");
    setMensaje("");
    setEditingId(usuario.id);
    setForm({
      nombres: usuario.nombres ?? "",
      apellido_paterno: usuario.apellido_paterno ?? "",
      apellido_materno: usuario.apellido_materno ?? "",
      fecha_nacimiento: usuario.fecha_nacimiento?.slice(0, 10) ?? "",
      correo: usuario.correo ?? "",
      celular: usuario.celular ?? "",
      password: "",
      rol: usuario.rol ?? "CLIENTE",
    });
  }

  function cancelarEdicion() {
    setEditingId(null);
    setForm(formularioVacio);
  }

  async function guardar(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMensaje("");
    try {
      const datos: Record<string, unknown> = { ...form };
      if (!form.password.trim()) delete datos.password;
      if (editingId) {
        await UsuariosService.actualizar(editingId, datos);
        setMensaje("Los datos del usuario se actualizaron.");
      } else {
        await UsuariosService.crear(datos);
        setMensaje("El usuario se creó correctamente.");
      }
      cancelarEdicion();
      await cargar();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el usuario.");
    } finally {
      setSaving(false);
    }
  }

  async function cambiarRol(usuario: Usuario, rol: Rol) {
    setError("");
    setMensaje("");
    try {
      await UsuariosService.cambiarRol(usuario.id, rol);
      setMensaje("El rol se actualizó.");
      await cargar();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo cambiar el rol.");
    }
  }

  async function cambiarEstado(usuario: Usuario) {
    const estado = usuario.estado === "Bloqueado" ? "Activo" : "Bloqueado";
    if (!window.confirm("¿Deseas cambiar el estado de esta cuenta a " + estado + "?")) return;
    setError("");
    setMensaje("");
    try {
      await UsuariosService.cambiarEstado(usuario.id, estado);
      setMensaje("El estado de la cuenta se actualizó.");
      await cargar();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar el estado.");
    }
  }

  async function eliminar(usuario: Usuario) {
    const nombre = [usuario.nombres, usuario.apellido_paterno].filter(Boolean).join(" ");
    if (!window.confirm("¿Eliminar la cuenta de " + (nombre || usuario.correo || "este usuario") + "? Sus datos se conservarán y la cuenta dejará de aparecer en los listados.")) return;
    setError("");
    setMensaje("");
    try {
      await UsuariosService.eliminar(usuario.id);
      if (editingId === usuario.id) cancelarEdicion();
      setMensaje("La cuenta se retiró del listado; sus datos se conservaron.");
      await cargar();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar el usuario.");
    }
  }

  /** RF07: restaura (recupera) un usuario eliminado lógicamente. */
  async function recuperar(usuario: Usuario) {
    const nombre = [usuario.nombres, usuario.apellido_paterno].filter(Boolean).join(" ");
    if (!window.confirm("¿Recuperar la cuenta de " + (nombre || usuario.correo || "este usuario") + "? Se restaurarán todas sus actividades.")) return;
    setError("");
    setMensaje("");
    try {
      await UsuariosService.recuperar(usuario.id);
      setMensaje("Usuario recuperado correctamente.");
      await cargar();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo recuperar el usuario.");
    }
  }

  return (
    <main style={{ minHeight: "100vh", background: "#f3faf5", color: "#173525" }}>
      <header style={{ background: "#198754", color: "white", padding: "16px 32px", fontWeight: 700 }}>
        Sistema de Gestión de Canchas
      </header>
      <div style={{ maxWidth: 1180, margin: "0 auto", padding: "30px 24px" }}>
        <Link href="/portal" style={{ color: "#146c43", textDecoration: "none" }}>← Volver al portal</Link>
        <h1 style={{ margin: "18px 0 5px", color: "#173525" }}>Gestión de usuarios</h1>
        <p style={{ marginTop: 0, color: "#64748b" }}>Administra cuentas, roles y estados. Las cuentas eliminadas se conservan en la base de datos.</p>
        <button
          type="button"
          onClick={() => { setMostrarEliminados((v) => !v); setMensaje(""); void cargar(); }}
          style={{ marginTop: 10, ...buttonStyle, background: mostrarEliminados ? "#e0f2fe" : "#f1f5f9", color: mostrarEliminados ? "#075985" : "#334155" }}
        >
          {mostrarEliminados ? "Ver activos" : "Ver eliminados"}
        </button>

        {error && <div role="alert" style={{ margin: "16px 0", padding: 12, border: "1px solid #fecaca", borderRadius: 8, background: "#fff1f2", color: "#9f1239" }}>{error}</div>}
        {mensaje && <div role="status" style={{ margin: "16px 0", padding: 12, border: "1px solid #bbf7d0", borderRadius: 8, background: "#ecfdf5", color: "#166534" }}>{mensaje}</div>}

        <section aria-labelledby="form-title" style={{ margin: "22px 0", padding: 20, border: "1px solid #d8eee0", borderRadius: 10, background: "white" }}>
          <h2 id="form-title" style={{ margin: "0 0 16px", fontSize: 19 }}>{editingId ? "Editar usuario" : "Crear usuario"}</h2>
          <form onSubmit={guardar} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", alignItems: "end", gap: 14 }}>
            {campos.map(([name, label, type]) => (
              <label key={name} style={{ color: "#365b47", fontSize: 13 }}>
                {label}
                <input
                  type={type}
                  value={form[name]}
                  onChange={(event) => setForm({ ...form, [name]: event.target.value })}
                  required
                  maxLength={name === "correo" ? 150 : 100}
                  style={inputStyle}
                />
              </label>
            ))}
            <label style={{ color: "#365b47", fontSize: 13 }}>
              Fecha de nacimiento
              <input type="date" value={form.fecha_nacimiento} onChange={(event) => setForm({ ...form, fecha_nacimiento: event.target.value })} required style={inputStyle} />
            </label>
            <label style={{ color: "#365b47", fontSize: 13 }}>
              {editingId ? "Nueva contraseña (opcional)" : "Contraseña"}
              <input type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} minLength={editingId ? 8 : 8} maxLength={72} required={!editingId} autoComplete="new-password" style={inputStyle} />
            </label>
            <label style={{ color: "#365b47", fontSize: 13 }}>
              Rol
              <select value={form.rol} onChange={(event) => setForm({ ...form, rol: event.target.value as Rol })} disabled={editingId === actorId} style={inputStyle}>
                <option value="ADMINISTRADOR">Administrador</option>
                <option value="EMPLEADO">Empleado</option>
                <option value="CLIENTE">Cliente</option>
              </select>
              {editingId === actorId && <small>No puedes cambiar tu propio rol.</small>}
            </label>
            <div style={{ display: "flex", gap: 8 }}>
              {editingId && <button type="button" onClick={cancelarEdicion} style={{ ...buttonStyle, border: "1px solid #cbd5e1", background: "white", color: "#365b47" }}>Cancelar</button>}
              <button type="submit" disabled={saving} style={{ ...buttonStyle, background: saving ? "#94a3b8" : "#198754", color: "white" }}>
                {saving ? "Guardando…" : editingId ? "Guardar cambios" : "Crear usuario"}
              </button>
            </div>
          </form>
        </section>

        <h2 style={{ margin: "28px 0 12px", fontSize: 19 }}>Cuentas registradas</h2>
        {loading ? (
          <p role="status" style={{ padding: 24, color: "#64748b" }}>Cargando usuarios…</p>
        ) : (
          <div style={{ overflowX: "auto", border: "1px solid #d8eee0", borderRadius: 10, background: "white" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 900, textAlign: "left" }}>
              <thead style={{ background: "#eaf6ee", color: "#14532d" }}>
                <tr>{["Nombre", "Correo", "Rol", "Estado", "Acciones"].map((label) => <th key={label} scope="col" style={{ padding: "12px 14px" }}>{label}</th>)}</tr>
              </thead>
              <tbody>
                {usuarios.map((usuario) => (
                  <tr key={usuario.id} style={{ borderTop: "1px solid #e2e8f0" }}>
                    <td style={{ padding: "12px 14px" }}>{[usuario.nombres, usuario.apellido_paterno, usuario.apellido_materno].filter(Boolean).join(" ") || "—"}</td>
                    <td style={{ padding: "12px 14px" }}>{usuario.correo ?? "—"}</td>
                    <td style={{ padding: "12px 14px" }}>
                      <select aria-label={"Rol de " + (usuario.correo ?? "usuario")} value={usuario.rol ?? "CLIENTE"} disabled={usuario.id === actorId} onChange={(event) => void cambiarRol(usuario, event.target.value as Rol)} style={{ ...inputStyle, margin: 0, width: "auto" }}>
                        <option value="ADMINISTRADOR">Administrador</option>
                        <option value="EMPLEADO">Empleado</option>
                        <option value="CLIENTE">Cliente</option>
                      </select>
                    </td>
                    <td style={{ padding: "12px 14px" }}>{usuario.estado ?? "—"}</td>
                    <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                      {usuario.deleted_at ? (
                        <button type="button" onClick={() => void recuperar(usuario)} style={{ ...buttonStyle, marginRight: 6, background: "#dcfce8", color: "#166534" }}>Recuperar</button>
                      ) : (
                        <>
                          <button type="button" onClick={() => editar(usuario)} style={{ ...buttonStyle, marginRight: 6, background: "#eaf6ee", color: "#146c43" }}>Editar</button>
                          <button type="button" onClick={() => void cambiarEstado(usuario)} disabled={usuario.id === actorId} style={{ ...buttonStyle, marginRight: 6, background: "#f1f5f9", color: "#334155", opacity: usuario.id === actorId ? 0.5 : 1 }}>{usuario.estado === "Bloqueado" ? "Activar" : "Bloquear"}</button>
                          {usuario.id !== actorId && <button type="button" onClick={() => void eliminar(usuario)} style={{ ...buttonStyle, background: "#fff1f2", color: "#9f1239" }}>Eliminar</button>}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
                {usuarios.length === 0 && <tr><td colSpan={5} style={{ padding: 28, textAlign: "center", color: "#64748b" }}>{mostrarEliminados ? "No hay usuarios eliminados para mostrar." : "No hay usuarios activos para mostrar."}</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
