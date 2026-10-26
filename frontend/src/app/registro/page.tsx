"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthService } from "@/services/api";
import styles from "../auth.module.css";

const formularioInicial = {
  nombres: "",
  apellido_paterno: "",
  apellido_materno: "",
  fecha_nacimiento: "",
  correo: "",
  celular: "",
  password: "",
};

type CampoRegistro = keyof typeof formularioInicial;
type ErroresRegistro = Partial<Record<CampoRegistro | "confirmarPassword", string>>;

function esMayorDeEdad(fecha: string): boolean {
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
  if (
    hoy.getUTCMonth() + 1 < mes ||
    (hoy.getUTCMonth() + 1 === mes && hoy.getUTCDate() < dia)
  ) edad -= 1;
  return edad >= 18;
}

function validar(
  datos: typeof formularioInicial,
  confirmarPassword: string,
): ErroresRegistro {
  const errores: ErroresRegistro = {};
  const nombreValido = /^[\p{L}][\p{L}\s'.-]*$/u;

  const camposNombre = [
    { campo: "nombres", etiqueta: "Los nombres", requerido: "Los nombres son obligatorios.", largo: "Los nombres no pueden superar 100 caracteres." },
    { campo: "apellido_paterno", etiqueta: "El apellido paterno", requerido: "El apellido paterno es obligatorio.", largo: "El apellido paterno no puede superar 100 caracteres." },
    { campo: "apellido_materno", etiqueta: "El apellido materno", requerido: "El apellido materno es obligatorio.", largo: "El apellido materno no puede superar 100 caracteres." },
  ] as const;
  for (const { campo, etiqueta, requerido, largo } of camposNombre) {
    const valor = datos[campo].trim();
    if (!valor) errores[campo] = requerido;
    else if (valor.length > 100) errores[campo] = largo;
    else if (!nombreValido.test(valor)) errores[campo] = `${etiqueta} solo pueden contener letras y separadores simples.`;
  }

  if (!datos.fecha_nacimiento) errores.fecha_nacimiento = "La fecha de nacimiento es obligatoria.";
  else if (!esMayorDeEdad(datos.fecha_nacimiento)) errores.fecha_nacimiento = "Debes tener al menos 18 años y seleccionar una fecha válida.";

  const correo = datos.correo.trim();
  if (!correo) errores.correo = "El correo electrónico es obligatorio.";
  else if (correo.length > 150) errores.correo = "El correo no puede superar 150 caracteres.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) errores.correo = "Ingresa un correo electrónico válido.";

  if (!/^\d{8,15}$/.test(datos.celular)) errores.celular = "El celular debe contener entre 8 y 15 dígitos.";
  if (datos.password.length < 8) errores.password = "La contraseña debe tener al menos 8 caracteres.";
  else if (datos.password.length > 72) errores.password = "La contraseña no puede superar 72 caracteres.";
  if (!confirmarPassword) errores.confirmarPassword = "Confirma tu contraseña.";
  else if (confirmarPassword !== datos.password) errores.confirmarPassword = "Las contraseñas no coinciden.";

  return errores;
}

function erroresServidor(mensaje: string): ErroresRegistro {
  const errores: ErroresRegistro = {};
  for (const parte of mensaje.split(/\s·\s/)) {
    if (/nombres/i.test(parte)) errores.nombres = parte;
    if (/apellido paterno/i.test(parte)) errores.apellido_paterno = parte;
    if (/apellido materno/i.test(parte)) errores.apellido_materno = parte;
    if (/fecha|mayor de edad/i.test(parte)) errores.fecha_nacimiento = parte;
    if (/correo/i.test(parte)) errores.correo = parte;
    if (/celular|teléfono/i.test(parte)) errores.celular = parte;
    if (/contraseña|password/i.test(parte)) errores.password = parte;
  }
  return errores;
}

export default function RegistroPage() {
  const router = useRouter();
  const [form, setForm] = useState(formularioInicial);
  const [confirmarPassword, setConfirmarPassword] = useState("");
  const [errores, setErrores] = useState<ErroresRegistro>({});
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setOk("");

    const erroresLocales = validar(form, confirmarPassword);
    setErrores(erroresLocales);
    if (Object.keys(erroresLocales).length > 0) {
      setError("Revisa los campos marcados antes de continuar.");
      return;
    }

    setEnviando(true);
    try {
      const result = await AuthService.registro({
        ...form,
        nombres: form.nombres.trim(),
        apellido_paterno: form.apellido_paterno.trim(),
        apellido_materno: form.apellido_materno.trim(),
        correo: form.correo.trim().toLowerCase(),
        celular: form.celular.trim(),
      });
      setOk(result.message ?? "Cuenta creada correctamente.");
      window.setTimeout(() => router.push("/login"), 1200);
    } catch (err: unknown) {
      const mensaje = err instanceof Error ? err.message : "No se pudo crear la cuenta.";
      const erroresApi = erroresServidor(mensaje);
      if (Object.keys(erroresApi).length > 0) {
        setErrores(erroresApi);
        setError("No se pudo completar el registro. Revisa los campos marcados.");
      } else {
        setError(mensaje);
      }
    } finally {
      setEnviando(false);
    }
  }

  const campos: { key: CampoRegistro; label: string; type: string; maxLength?: number; autoComplete?: string }[] = [
    { key: "nombres", label: "Nombres", type: "text", maxLength: 100, autoComplete: "given-name" },
    { key: "apellido_paterno", label: "Apellido paterno", type: "text", maxLength: 100, autoComplete: "family-name" },
    { key: "apellido_materno", label: "Apellido materno", type: "text", maxLength: 100 },
    { key: "fecha_nacimiento", label: "Fecha de nacimiento", type: "date" },
    { key: "correo", label: "Correo electrónico", type: "email", maxLength: 150, autoComplete: "email" },
    { key: "celular", label: "Celular", type: "tel", maxLength: 15, autoComplete: "tel" },
    { key: "password", label: "Contraseña", type: "password", maxLength: 72, autoComplete: "new-password" },
  ];

  const estiloCampo = (invalido: boolean) => ({
    display: "block",
    width: "100%",
    padding: 11,
    border: `1px solid ${invalido ? "#be123c" : "#cbd5e1"}`,
    borderRadius: 7,
    marginTop: 5,
    outlineColor: invalido ? "#be123c" : "#198754",
  });

  return (
    <main className={styles.page} style={{ minHeight: "100vh", background: "#ecfdf5", padding: "42px 20px" }}>
      <section className={`${styles.card} ${styles.wide}`} style={{ width: "100%", maxWidth: 760, margin: "0 auto", background: "white", padding: 30, borderRadius: 14, boxShadow: "0 8px 24px rgba(20,83,45,.12)" }}>
        <Link href="/login" style={{ color: "#146c43" }}>← Volver al inicio de sesión</Link>
        <h1 style={{ color: "#173525", margin: "18px 0 5px" }}>Crear cuenta</h1>
        <p style={{ color: "#64748b", marginBottom: 20 }}>Regístrate como cliente para consultar y solicitar reservas. Debes ser mayor de edad.</p>

        {error && <div role="alert" style={{ background: "#fff1f2", color: "#9f1239", padding: 12, borderRadius: 8, marginBottom: 16 }}>{error}</div>}
        {ok && <div role="status" style={{ background: "#ecfdf5", color: "#166534", padding: 12, borderRadius: 8, marginBottom: 16 }}>{ok}</div>}

        <form onSubmit={submit} noValidate style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(230px,1fr))", gap: 15 }}>
          {campos.map(({ key, label, type, maxLength, autoComplete }) => (
            <label key={key} style={{ color: "#243b2e", fontWeight: 600 }}>
              {label}
              <input
                type={type}
                value={form[key]}
                maxLength={maxLength}
                autoComplete={autoComplete}
                required
                inputMode={key === "celular" ? "numeric" : undefined}
                aria-invalid={Boolean(errores[key])}
                aria-describedby={errores[key] ? `${key}-error` : undefined}
                onChange={(event) => {
                  const valor = event.target.value;
                  setForm((actual) => ({ ...actual, [key]: valor }));
                  setErrores((actual) => ({ ...actual, [key]: undefined, ...(key === "password" ? { confirmarPassword: undefined } : {}) }));
                }}
                onBlur={() => {
                  const nuevosErrores = validar(form, confirmarPassword);
                  setErrores((actuales) => ({ ...actuales, [key]: nuevosErrores[key] }));
                }}
                style={estiloCampo(Boolean(errores[key]))}
              />
              {errores[key] && <span id={`${key}-error`} style={{ display: "block", color: "#be123c", fontSize: 13, fontWeight: 400, marginTop: 5 }}>{errores[key]}</span>}
              {key === "password" && <span style={{ display: "block", color: "#64748b", fontSize: 12, fontWeight: 400, marginTop: 5 }}>Usa entre 8 y 72 caracteres.</span>}
            </label>
          ))}

          <label style={{ color: "#243b2e", fontWeight: 600 }}>
            Confirmar contraseña
            <input
              type="password"
              value={confirmarPassword}
              maxLength={72}
              autoComplete="new-password"
              required
              aria-invalid={Boolean(errores.confirmarPassword)}
              aria-describedby={errores.confirmarPassword ? "confirmarPassword-error" : undefined}
              onChange={(event) => {
                setConfirmarPassword(event.target.value);
                setErrores((actual) => ({ ...actual, confirmarPassword: undefined }));
              }}
              onBlur={() => {
                const nuevosErrores = validar(form, confirmarPassword);
                setErrores((actuales) => ({ ...actuales, confirmarPassword: nuevosErrores.confirmarPassword }));
              }}
              style={estiloCampo(Boolean(errores.confirmarPassword))}
            />
            {errores.confirmarPassword && <span id="confirmarPassword-error" style={{ display: "block", color: "#be123c", fontSize: 13, fontWeight: 400, marginTop: 5 }}>{errores.confirmarPassword}</span>}
          </label>

          <button type="submit" disabled={enviando} style={{ gridColumn: "1 / -1", background: enviando ? "#6b9d80" : "#198754", color: "white", border: 0, borderRadius: 7, padding: 12, fontWeight: 700, cursor: enviando ? "wait" : "pointer" }}>
            {enviando ? "Creando cuenta…" : "Crear cuenta"}
          </button>
        </form>
      </section>
    </main>
  );
}
