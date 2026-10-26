"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UsuariosService } from "@/services/api";
import { colores, estilos } from "@/styles/ui";

type Rol = "ADMINISTRADOR" | "EMPLEADO" | "CLIENTE";

type VistaUsuario = "activos" | "bloqueados" | "eliminados";

type Usuario = {
  id: string;
  nombres?: string;
  apellido_paterno?: string;
  apellido_materno?: string;
  fecha_nacimiento?: string;
  correo?: string;
  celular?: string;
  rol?: string;
  estado?: string;
  /* Fecha/hora en que el usuario fue dado de baja (soft-delet). */
  deleted_at?: string | null;
};

const formularioVacio: FormularioUsuario = {
  nombres: "",
  apellido_paterno: "",
  apellido_materno: "",
  correo: "",
  fecha_nacimiento: "",
  password: "",
  rol: "EMPLEADO",
  celular: "",
  celular_emergencia: "",
};

type FormularioUsuario = {
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string;
  correo: string;
  fecha_nacimiento: string;
  password: string;
  rol: Rol;
  celular?: string;
  celular_emergencia?: string;
};

const campos: Array<[keyof FormularioUsuario, string, "text" | "email" | "password"]> = [
  ["nombres", "Nombres", "text"],
  ["apellido_paterno", "Apellido paterno", "text"],
  ["apellido_materno", "Apellido materno", "text"],
  ["correo", "Correo electr\u00f3nico", "email"],
  ["celular", "Celular", "text"],
  ["celular_emergencia", "Celular emergencia", "text"],
];

export default function UsuariosPage() {
  const router = useRouter();
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [form, setForm] = useState<FormularioUsuario>({ ...formularioVacio, rol: "EMPLEADO" });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [vistaUsuario, setVistaUsuario] = useState<VistaUsuario>("activos");
  const [actorId, setActorId] = useState<string | null>(null);

  const cargar = async (vista: VistaUsuario = vistaUsuario) => {
    setLoading(true);
    setError("");
    setMensaje("");
    try {
      const data = vista === "eliminados"
        ? await UsuariosService.listarEliminados()
        : await UsuariosService.listar();
      const filtrado = vista === "bloqueados"
        ? data.filter((u) => typeof u.estado === "string" && u.estado.toLowerCase() === "bloqueado")
        : vista === "activos"
          ? data.filter((u) => String(u.estado ?? "").toLowerCase() !== "bloqueado")
          : data;
      setUsuarios((filtrado ?? []) as Usuario[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error desconocido");
    } finally {
      setLoading(false);
    }
  };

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
      setActorId(usuario.id ?? null);
    } catch {
      router.replace("/login");
      return;
    }
    void cargar();
  }, [router]);

  const resetFormulario = () => {
    setForm({ ...formularioVacio, rol: "EMPLEADO" });
    setEditingId(null);
  };

  const editar = (usuario: Usuario) => {
    setError("");
    setMensaje("");
    setEditingId(usuario.id);
    setForm({
      nombres: usuario.nombres ?? "",
      apellido_paterno: usuario.apellido_paterno ?? "",
      apellido_materno: usuario.apellido_materno ?? "",
      correo: usuario.correo ?? "",
      fecha_nacimiento: usuario.fecha_nacimiento?.slice(0, 10) ?? "",
      password: "",
      rol: (usuario.rol as Rol) ?? "CLIENTE",
      celular: usuario.celular ?? "",
      celular_emergencia: "",
    });
  };

  const cancelarEdicion = () => {
    resetFormulario();
  };

  const guardar = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMensaje("");
    try {
      const datos: Record<string, unknown> = { ...form };
      if (!form.password.trim()) delete datos.password;
      if (editingId) {
        await UsuariosService.actualizar(editingId, datos);
        setMensaje("Usuario actualizado correctamente");
      } else {
        await UsuariosService.crear(form);
        setMensaje("Usuario creado correctamente");
      }
      resetFormulario();
      await cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error desconocido");
    } finally {
      setSaving(false);
    }
  };

  const cambiarEstado = async (usuario: Usuario) => {
    const estado = usuario.estado === "Bloqueado" ? "Activo" : "Bloqueado";
    if (!window.confirm("¿Deseas cambiar el estado de esta cuenta a " + estado + "?")) return;
    setError("");
    setMensaje("");
    try {
      await UsuariosService.cambiarEstado(usuario.id, estado);
      await cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error desconocido");
    }
  };

  const cambiarRol = async (usuario: Usuario, rol: Rol) => {
    if (!confirm("¿Cambiar el rol de este usuario? No se podrá deshacer.")) return;
    setError("");
    setMensaje("");
    try {
      await UsuariosService.cambiarRol(usuario.id, rol);
      await cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error desconocido");
    }
  };

  const eliminar = async (usuario: Usuario) => {
    if (!confirm("¿Estás seguro de eliminar este usuario?")) return;
    setError("");
    setMensaje("");
    try {
      await UsuariosService.eliminar(usuario.id);
      setMensaje("Usuario eliminado correctamente");
      await cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error desconocido");
    }
  };

  const recuperar = async (usuario: Usuario) => {
    setError("");
    setMensaje("");
    try {
      await UsuariosService.recuperar(usuario.id);
      setMensaje("Usuario recuperado correctamente");
      await cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error desconocido");
    }
  };

  return (
    <main style={estilos.pageBg}>
      <header style={estilos.header}>
        Sistema de Gestión de Canchas
      </header>
      <div style={estilos.container}>
        <Link href="/portal" style={{ color: colores.primaryHover, textDecoration: "none", fontSize: 14 }}>← Volver al portal</Link>
        <h1 style={{ margin: "18px 0 5px", color: colores.slate, fontSize: 24, fontWeight: 700 }}>Gestión de usuarios</h1>
        <p style={{ marginTop: 0, color: colores.slateClaro, marginBottom: 16 }}>Administra cuentas, roles y estados. Las cuentas eliminadas se conservan en la base de datos.
        </p>
        <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
          <button
            type="button"
            onClick={() => { setVistaUsuario("activos"); setMensaje(""); void cargar("activos"); }}
            style={{
              ...estilos.btn,
              background: vistaUsuario === "activos" ? colores.primaryBg : colores.white,
              color: vistaUsuario === "activos" ? colores.primaryText : colores.slateOscuro,
              border: `1px solid ${vistaUsuario === "activos" ? colores.primaryClaro : colores.slateBorderInput}`,
              opacity: vistaUsuario === "activos" ? 1 : 0.55,
            }}
          >
            Ver activos
          </button>
          <button
            type="button"
            onClick={() => { setVistaUsuario("bloqueados"); setMensaje(""); void cargar("bloqueados"); }}
            style={{
              ...estilos.btn,
              background: vistaUsuario === "bloqueados" ? colores.primaryBg : colores.white,
              color: vistaUsuario === "bloqueados" ? colores.primaryText : colores.slateOscuro,
              border: `1px solid ${vistaUsuario === "bloqueados" ? colores.primaryClaro : colores.slateBorderInput}`,
              opacity: vistaUsuario === "bloqueados" ? 1 : 0.55,
            }}
          >
            Ver bloqueados
          </button>
          <button
            type="button"
            onClick={() => { setVistaUsuario("eliminados"); setMensaje(""); void cargar("eliminados"); }}
            style={{
              ...estilos.btn,
              background: vistaUsuario === "eliminados" ? colores.primaryBg : colores.white,
              color: vistaUsuario === "eliminados" ? colores.primaryText : colores.slateOscuro,
              border: `1px solid ${vistaUsuario === "eliminados" ? colores.primaryClaro : colores.slateBorderInput}`,
              opacity: vistaUsuario === "eliminados" ? 1 : 0.55,
            }}
          >
            Ver eliminados
          </button>
        </div>

        {error && <div role="alert" style={estilos.alertError}>{error}</div>}
        {mensaje && <div role="status" style={estilos.alertSuccess}>{mensaje}</div>}

        <section aria-labelledby="form-title" style={estilos.card}>
          <h2 id="form-title" style={{ margin: "0 0 16px", fontSize: 19, color: colores.slate }}>{editingId ? "Editar usuario" : "Crear usuario"}</h2>
          <form onSubmit={guardar} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", alignItems: "end", gap: 14 }}>
            {campos.map(([name, label, type]) => (
              <label key={name} style={estilos.label}>
                {label}
                <input
                  type={type}
                  value={form[name]}
                  onChange={(event) => setForm({ ...form, [name]: event.target.value })}
                  required
                  maxLength={name === "correo" ? 150 : 100}
                  style={estilos.input}
                />
              </label>
            ))}
            <label style={estilos.label}>
              Fecha de nacimiento
              <input type="date" value={form.fecha_nacimiento} onChange={(event) => setForm({ ...form, fecha_nacimiento: event.target.value })} required style={estilos.input} />
            </label>
            <label style={estilos.label}>
              {editingId ? "Nueva contraseña (opcional)" : "Contraseña"}
              <input type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} minLength={8} maxLength={72} required={!editingId} autoComplete="new-password" style={estilos.input} />
            </label>
            <label style={estilos.label}>
              Rol
              <select value={form.rol} onChange={(event) => setForm({ ...form, rol: event.target.value as Rol })} disabled={editingId === actorId} style={estilos.input}>
                <option value="ADMINISTRADOR">Administrador</option>
                <option value="EMPLEADO">Empleado</option>
                <option value="CLIENTE">Cliente</option>
              </select>
              {editingId === actorId && <small style={{ color: colores.slateClaro }}>No puedes cambiar tu propio rol.</small>}
            </label>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              {editingId && (
                <button type="button" onClick={cancelarEdicion} style={{ ...estilos.btn, background: colores.slateBadge, color: colores.slateOscuro, border: `1px solid ${colores.slateBorderInput}` }}>Cancelar</button>
              )}
              <button type="submit" disabled={saving} style={{ ...estilos.btnPrimary, background: saving ? colores.slateClaro : colores.emerald, color: colores.white, border: `1px solid ${saving ? colores.slateBorderInput : colores.emerald}` }}>
                {saving ? "Guardando…" : editingId ? "Guardar cambios" : "Crear usuario"}
              </button>
            </div>
          </form>
        </section>

        <h2 style={{ margin: "28px 0 12px", fontSize: 19, color: colores.slate }}>Cuentas registradas</h2>
        {loading ? (
          <p role="status" style={{ padding: 24, color: colores.slateClaro }}>Cargando usuarios…</p>
        ) : (
          <div style={estilos.tablaContainer}>
            <table style={estilos.tabla}>
              <thead style={estilos.tablaThead}>
                <tr>{["Nombre", "Correo", "Rol", "Estado", "Acciones"].map((label) => <th key={label} scope="col" style={estilos.tablaTh}>{label}</th>)}</tr>
              </thead>
              <tbody>
                {usuarios.map((usuario) => (
                  <tr key={usuario.id} style={{ borderTop: `1px solid ${colores.slateBorder}` }}>
                    <td style={estilos.tablaTd}>{[usuario.nombres, usuario.apellido_paterno, usuario.apellido_materno].filter(Boolean).join(" ") || "—"}</td>
                    <td style={estilos.tablaTd}>{usuario.correo ?? "—"}</td>
                    <td style={estilos.tablaTd}>
                      <select aria-label={"Rol de " + (usuario.correo ?? "usuario")} value={usuario.rol ?? "CLIENTE"} disabled={usuario.id === actorId} onChange={(event) => void cambiarRol(usuario, event.target.value as Rol)} style={{ ...estilos.input, margin: 0, maxWidth: 160 }}>
                        <option value="ADMINISTRADOR">Administrador</option>
                        <option value="EMPLEADO">Empleado</option>
                        <option value="CLIENTE">Cliente</option>
                      </select>
                    </td>
                    <td style={estilos.tablaTd}>
                      {typeof usuario.estado === "string" && usuario.estado.toLowerCase() === "bloqueado" ? (
                        <span style={{ color: colores.blocked, fontWeight: 600 }}>Bloqueado</span>
                      ) : (
                        <span style={{ color: colores.success, fontWeight: 600 }}>Activo</span>
                      )}
                    </td>
                    <td style={{ ...estilos.tablaTd, whiteSpace: "nowrap" }}>
                      {usuario.deleted_at ? (
                        <button type="button" onClick={() => void recuperar(usuario)} style={{ ...estilos.btn, background: colores.successBg, color: colores.emeraldText, border: `1px solid ${colores.emeraldBg}`, marginRight: 6 }}>Recuperar</button>
                      ) : (
                        <>
                          <button type="button" onClick={() => editar(usuario)} style={{ ...estilos.btn, background: colores.primaryBg, color: colores.primaryText, border: `1px solid ${colores.primaryClaro}`, marginRight: 6 }}>Editar</button>
                          <button type="button" onClick={() => void cambiarEstado(usuario)} disabled={usuario.id === actorId} style={{ ...estilos.btn, marginRight: 6, background: colores.slateBadge, color: colores.slateOscuro, border: `1px solid ${colores.slateBorderInput}`, opacity: usuario.id === actorId ? 0.5 : 1 }}>{typeof usuario.estado === "string" && usuario.estado.toLowerCase() === "bloqueado" ? "Activar" : "Bloquear"}</button>
                          {usuario.id !== actorId && <button type="button" onClick={() => void eliminar(usuario)} style={estilos.btnDanger}>Eliminar</button>}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
                {usuarios.length === 0 && <tr><td colSpan={5} style={{ padding: 28, textAlign: "center", color: colores.slateClaro }}>{vistaUsuario === "eliminados" ? "No hay usuarios eliminados para mostrar." : vistaUsuario === "bloqueados" ? "No hay usuarios bloqueados para mostrar." : "No hay usuarios activos para mostrar."}</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}


