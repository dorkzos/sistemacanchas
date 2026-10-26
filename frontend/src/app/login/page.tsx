"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthService } from "@/services/api";
import styles from "../auth.module.css";

export default function LoginPage() {
  const router = useRouter();
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const result = await AuthService.login(correo, password);
      const token = result.token ?? result.accessToken;
      if (!token) throw new Error('El servidor no devolvió una sesión válida.');
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('access_token', token);
        window.localStorage.setItem('usuario', JSON.stringify(result.usuario));
      }
      router.push("/portal");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar sesión.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className={styles.page} style={{ minHeight: "100vh", background: "#ecfdf5", display: "grid", placeItems: "center", padding: 24 }}>
      <section className={styles.card} style={{ width: "100%", maxWidth: 430, background: "white", padding: 30, borderRadius: 14, boxShadow: "0 8px 24px rgba(20,83,45,.12)" }}>
        <Link className={styles.brand} href="/" style={{ display: "inline-block", color: "#198754", fontWeight: 700, marginBottom: 20, textDecoration: "none" }}>CourtFlow</Link>
        <h1 style={{ color: "#173525", margin: "0 0 8px" }}>Iniciar sesión</h1>
        <p style={{ color: "#64748b" }}>Accede según el rol asignado a tu cuenta.</p>
        {error && <div role="alert" style={{ background: "#fff1f2", color: "#9f1239", padding: 12, borderRadius: 8, marginBottom: 14 }}>{error}</div>}
        <form onSubmit={submit} style={{ display: "grid", gap: 14 }}>
          <label>Correo<input type="email" value={correo} onChange={(e) => setCorreo(e.target.value)} required style={{ display: "block", width: "100%", padding: 10, border: "1px solid #cbd5e1", borderRadius: 7, marginTop: 5 }} /></label>
          <label>Contraseña<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required style={{ display: "block", width: "100%", padding: 10, border: "1px solid #cbd5e1", borderRadius: 7, marginTop: 5 }} /></label>
          <button disabled={loading} style={{ background: "#198754", color: "white", border: 0, borderRadius: 7, padding: 11, fontWeight: 700 }}>{loading ? "Ingresando..." : "Ingresar"}</button>
        </form>
        <p style={{ marginTop: 18, color: "#64748b" }}>¿No tienes cuenta? <Link href="/registro" style={{ color: "#146c43" }}>Regístrate</Link></p>
      </section>
    </main>
  );
}
