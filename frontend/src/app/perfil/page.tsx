"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthService, AuthUser } from "@/services/api";

type PerfilFormulario = {
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string;
  fecha_nacimiento: string;
  correo: string;
  celular: string;
  password: string;
  confirmarPassword: string;
};

const vacio: PerfilFormulario = {
  nombres: "",
  apellido_paterno: "",
  apellido_materno: "",
  fecha_nacimiento: "",
  correo: "",
  celular: "",
  password: "",
  confirmarPassword: "",
};

function fechaValidaYMayor(fecha: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const nacimiento = new Date(Date.UTC(anio, mes - 1, dia));
  if (
    nacimiento.getUTCFullYear() !== anio ||
    nacimiento.getUTCMonth() !== mes - 1 ||
    nacimiento.getUTCDate() !== dia
  ) return false;

  const hoy = new Date();
  let edad = hoy.getUTCFullYear() - anio;
  if (hoy.getUTCMonth() + 1 < mes || (hoy.getUTCMonth() + 1 === mes && hoy.getUTCDate() < dia)) edad -= 1;
  return edad >= 18;
}

function validar(datos: PerfilFormulario): string {
  const nombre = /^[\p{L}][\p{L}\s'.-]*$/u;
  for (const [etiqueta, valor] of [
    ["Los nombres", datos.nombres],
    ["El apellido paterno", datos.apellido_paterno],
    ["El apellido materno", datos.apellido_materno],
  ]) {
    const texto = String(valor).trim();
    if (!texto) return `${etiqueta} son obligatorios.`;
    if (texto.length > 100 || !nombre.test(texto)) return `${etiqueta} no tiene un formato válido.`;
  }
  if (!fechaValidaYMayor(datos.fecha_nacimiento)) return "La fecha debe ser válida y corresponder a una persona mayor de edad.";
  if (datos.correo.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.correo.trim())) return "Ingresa un correo electrónico válido (máximo 150 caracteres).";
  if (!/^\d{8,15}$/.test(datos.celular)) return "El celular debe contener entre 8 y 15 dígitos.";
  if (datos.password && (datos.password.length < 8 || datos.password.length > 72)) return "La nueva contraseña debe tener entre 8 y 72 caracteres.";
  if (datos.password !== datos.confirmarPassword) return "Las contraseñas no coinciden.";
  return "";
}

function adaptarPerfil(usuario: AuthUser): PerfilFormulario {
  return {
    nombres: usuario.nombres ?? "",
    apellido_paterno: usuario.apellido_paterno ?? "",
    apellido_materno: usuario.apellido_materno ?? "",
    fecha_nacimiento: usuario.fecha_nacimiento?.slice(0, 10) ?? "",
    correo: usuario.correo ?? "",
    celular: usuario.celular ?? "",
    password: "",
    confirmarPassword: "",
  };
}

export default function PerfilPage() {
  const router = useRouter();
  const [form, setForm] = useState(vacio);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  useEffect(() => {
    const token = window.localStorage.getItem("access_token") ?? window.localStorage.getItem("token");
    if (!token) {
      router.replace("/login");
      return;
    }
    AuthService.perfil()
      .then((perfil) => setForm(adaptarPerfil(perfil)))
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "No se pudo cargar tu perfil.");
        if (err instanceof Error && /401|unauthorized|no autorizado/i.test(err.message)) {
          AuthService.cerrarSesion();
          router.replace("/login");
        }
      })
      .finally(() => setCargando(false));
  }, [router]);

  async function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMensaje("");
    const errorValidacion = validar(form);
    if (errorValidacion) {
      setError(errorValidacion);
      return;
    }

    setGuardando(true);
    try {
      const datos: Record<string, unknown> = {
        nombres: form.nombres.trim(),
        apellido_paterno: form.apellido_paterno.trim(),
        apellido_materno: form.apellido_materno.trim(),
        fecha_nacimiento: form.fecha_nacimiento,
        correo: form.correo.trim().toLowerCase(),
        celular: form.celular.trim(),
      };
      if (form.password) datos.password = form.password;
      const actualizado = await AuthService.actualizarPerfil(datos);
      setForm(adaptarPerfil(actualizado));
      try {
        const guardado = JSON.parse(window.localStorage.getItem("usuario") ?? "{}") as AuthUser;
        window.localStorage.setItem("usuario", JSON.stringify({ ...guardado, ...actualizado }));
      } catch {
        window.localStorage.setItem("usuario", JSON.stringify(actualizado));
      }
      setMensaje("Tus datos se actualizaron correctamente.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar tu perfil.");
    } finally {
      setGuardando(false);
    }
  }

  const campos: { key: Exclude<keyof PerfilFormulario, "password" | "confirmarPassword">; label: string; type: string; maxLength?: number }[] = [
    { key: "nombres", label: "Nombres", type: "text", maxLength: 100 },
    { key: "apellido_paterno", label: "Apellido paterno", type: "text", maxLength: 100 },
    { key: "apellido_materno", label: "Apellido materno", type: "text", maxLength: 100 },
    { key: "fecha_nacimiento", label: "Fecha de nacimiento", type: "date" },
    { key: "correo", label: "Correo electrónico", type: "email", maxLength: 150 },
    { key: "celular", label: "Celular", type: "tel", maxLength: 15 },
  ];

  const estiloInput = { display: "block", width: "100%", padding: 11, border: "1px solid #b7d7c4", borderRadius: 7, marginTop: 5 };
  const actualizar = (campo: keyof PerfilFormulario, valor: string) => setForm((actual) => ({ ...actual, [campo]: valor }));

  return (
    <main style={{ minHeight: "100vh", background: "#f0fdf4", padding: "32px 20px" }}>
      <section style={{ width: "100%", maxWidth: 820, margin: "0 auto", background: "white", padding: 30, borderRadius: 14, boxShadow: "0 8px 24px rgba(20,83,45,.10)" }}>
        <Link href="/portal" style={{ color: "#146c43" }}>← Volver al portal</Link>
        <h1 style={{ color: "#173525", margin: "18px 0 5px" }}>Mi perfil</h1>
        <p style={{ color: "#64748b", marginBottom: 20 }}>Actualiza tus datos de contacto. Deja la contraseña en blanco si no quieres cambiarla.</p>
        {error && <div role="alert" style={{ background: "#fff1f2", color: "#9f1239", padding: 12, borderRadius: 8, marginBottom: 16 }}>{error}</div>}
        {mensaje && <div role="status" style={{ background: "#ecfdf5", color: "#166534", padding: 12, borderRadius: 8, marginBottom: 16 }}>{mensaje}</div>}
        {cargando ? <p style={{ color: "#64748b" }}>Cargando tu perfil…</p> : (
          <form onSubmit={guardar} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(230px,1fr))", gap: 15 }}>
            {campos.map(({ key, label, type, maxLength }) => (
              <label key={key} style={{ color: "#243b2e", fontWeight: 600 }}>
                {label}
                <input type={type} value={form[key]} maxLength={maxLength} required style={estiloInput} onChange={(event) => actualizar(key, event.target.value)} />
              </label>
            ))}
            <label style={{ color: "#243b2e", fontWeight: 600 }}>
              Nueva contraseña (opcional)
              <input type="password" value={form.password} maxLength={72} autoComplete="new-password" style={estiloInput} onChange={(event) => actualizar("password", event.target.value)} />
            </label>
            <label style={{ color: "#243b2e", fontWeight: 600 }}>
              Confirmar nueva contraseña
              <input type="password" value={form.confirmarPassword} maxLength={72} autoComplete="new-password" style={estiloInput} onChange={(event) => actualizar("confirmarPassword", event.target.value)} />
            </label>
            <button type="submit" disabled={guardando} style={{ gridColumn: "1 / -1", background: guardando ? "#6b9d80" : "#198754", color: "white", border: 0, borderRadius: 7, padding: 12, fontWeight: 700, cursor: guardando ? "wait" : "pointer" }}>
              {guardando ? "Guardando…" : "Guardar cambios"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
