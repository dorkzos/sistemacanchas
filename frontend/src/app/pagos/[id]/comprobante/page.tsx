"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { PagosService, PagoApi } from "@/services/api";

const dinero = (valor: number | string | null | undefined) => {
  const n = Number(valor);
  return `Bs. ${(Number.isFinite(n) ? n : 0).toFixed(2)}`;
};
const fecha = (valor?: string) => valor ? new Date(valor).toLocaleString("es-BO") : "—";

export default function ComprobantePagoPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [pago, setPago] = useState<PagoApi | null>(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);
  const [descargando, setDescargando] = useState(false);

  useEffect(() => {
    const token = window.localStorage.getItem("access_token") ?? window.localStorage.getItem("token");
    if (!token) {
      router.replace("/login");
      return;
    }
    const id = Number(params.id);
    if (!Number.isInteger(id) || id < 1) {
      setError("El identificador del pago no es válido.");
      setCargando(false);
      return;
    }
    PagosService.comprobante(id)
      .then(setPago)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "No se pudo cargar el comprobante."))
      .finally(() => setCargando(false));
  }, [params.id, router]);

  async function descargarPdf() {
    if (!pago?.comprobante) return;
    try {
      setDescargando(true);
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF({ unit: "mm", format: "a4" });
      const reserva = pago.reserva;
      let y = 22;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(18);
      pdf.text("Comprobante de pago", 18, y);
      y += 10;
      pdf.setFontSize(11);
      pdf.text(`Codigo: ${pago.comprobante.codigoUnico ?? "-"}`, 18, y);
      y += 8;
      pdf.setFont("helvetica", "normal");
      [`Pago: #${pago.id_pago}`, `Reserva: #${reserva?.id_reserva ?? "-"}`, `Monto: ${dinero(pago.monto)}`, `Metodo: ${pago.metodo ?? "-"}`, `Referencia: ${pago.referenciaPago ?? "-"}`, `Fecha: ${fecha(pago.fechaPago)}`]
        .forEach((linea) => { pdf.text(linea, 18, y); y += 7; });
      y += 4;
      pdf.setFont("helvetica", "bold");
      pdf.text("Detalle de reserva", 18, y);
      y += 8;
      pdf.setFont("helvetica", "normal");
      (reserva?.detalles ?? []).forEach((detalle) => {
        const linea = `${detalle.cancha?.nombreCancha ?? "Cancha deportiva"} | ${detalle.hora_inicio ?? "-"}-${detalle.hora_fin ?? "-"} | ${dinero(detalle.subtotal)}`;
        pdf.text(linea.slice(0, 110), 18, y);
        y += 7;
      });
      pdf.save(`comprobante-${pago.comprobante.codigoUnico ?? pago.id_pago}.pdf`);
    } catch {
      setError("No se pudo descargar el comprobante en PDF.");
    } finally {
      setDescargando(false);
    }
  }

  async function copiarCodigo() {
    if (pago?.comprobante?.codigoUnico) await navigator.clipboard.writeText(pago.comprobante.codigoUnico);
  }

  if (cargando) return <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#f0fdf4", color: "#14532d" }}>Cargando comprobante…</main>;
  if (error || !pago?.comprobante) return <main style={{ maxWidth: 720, margin: "60px auto", padding: 24, color: "#9f1239" }}><p role="alert">{error || "No existe un comprobante para este pago."}</p><Link href="/pagos" style={{ color: "#146c43" }}>Volver a pagos</Link></main>;

  const reserva = pago.reserva;
  return (
    <main style={{ minHeight: "100vh", background: "#f1f5f9", padding: 28, color: "#173525" }}>
      <div className="no-print" style={{ maxWidth: 780, margin: "0 auto 18px", display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <Link href="/pagos" style={{ color: "#146c43" }}>← Volver a pagos</Link>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><button type="button" onClick={() => void copiarCodigo()} style={{ background: "white", color: "#146c43", border: "1px solid #198754", borderRadius: 7, padding: "9px 15px", fontWeight: 700 }}>Copiar código</button><button type="button" disabled={descargando} onClick={() => void descargarPdf()} style={{ background: "#146c43", color: "white", border: 0, borderRadius: 7, padding: "9px 15px", fontWeight: 700 }}>{descargando ? "Generando…" : "Descargar PDF"}</button><button type="button" onClick={() => window.print()} style={{ background: "#198754", color: "white", border: 0, borderRadius: 7, padding: "9px 15px", fontWeight: 700 }}>Imprimir</button></div>
      </div>
      <article style={{ maxWidth: 780, margin: "0 auto", background: "white", padding: 36, borderRadius: 12, boxShadow: "0 6px 24px rgba(15,23,42,.08)" }}>
        <header style={{ display: "flex", justifyContent: "space-between", gap: 20, borderBottom: "2px solid #d8eee0", paddingBottom: 20 }}>
          <div><p style={{ color: "#146c43", fontSize: 13, fontWeight: 700, margin: "0 0 8px" }}>SISTEMA DE GESTIÓN DE CANCHAS DEPORTIVAS</p><h1 style={{ margin: 0 }}>Comprobante de pago</h1><p style={{ color: "#64748b", marginBottom: 0 }}>Documento generado para un pago aprobado.</p></div>
          <div style={{ textAlign: "right" }}><strong style={{ display: "block", color: "#14532d" }}>{pago.comprobante.codigoUnico ?? "—"}</strong><span style={{ color: "#64748b", fontSize: 13 }}>Pago aprobado</span></div>
        </header>
        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 18, padding: "24px 0", borderBottom: "1px solid #e2e8f0" }}>
          <div><span style={{ display: "block", color: "#64748b", fontSize: 13 }}>Monto pagado</span><strong>{dinero(pago.monto)}</strong></div>
          <div><span style={{ display: "block", color: "#64748b", fontSize: 13 }}>Método</span><strong>{pago.metodo ?? "—"}</strong></div>
          <div><span style={{ display: "block", color: "#64748b", fontSize: 13 }}>Referencia</span><strong>{pago.referenciaPago ?? "—"}</strong></div>
          <div><span style={{ display: "block", color: "#64748b", fontSize: 13 }}>Fecha de pago</span><strong>{fecha(pago.fechaPago)}</strong></div>
          <div><span style={{ display: "block", color: "#64748b", fontSize: 13 }}>Reserva</span><strong>#{reserva?.id_reserva ?? "—"}</strong></div>
          <div><span style={{ display: "block", color: "#64748b", fontSize: 13 }}>Fecha de reserva</span><strong>{reserva?.fecha_reserva ? fecha(reserva.fecha_reserva) : "—"}</strong></div>
        </section>
        <section style={{ paddingTop: 22 }}>
          <h2 style={{ fontSize: 18 }}>Detalle de reserva</h2>
          <table style={{ width: "100%", borderCollapse: "collapse" }}><thead><tr style={{ background: "#eaf6ee", textAlign: "left" }}>{["Cancha", "Horario", "Subtotal"].map((item) => <th key={item} style={{ padding: 11 }}>{item}</th>)}</tr></thead><tbody>
            {(reserva?.detalles ?? []).map((detalle, index) => <tr key={`${detalle.hora_inicio ?? 'sin-hora'}-${detalle.hora_fin ?? 'sin-fin'}-${index}`} style={{ borderBottom: "1px solid #e2e8f0" }}><td style={{ padding: 11 }}>{detalle.cancha?.nombreCancha ?? "Cancha deportiva"}</td><td style={{ padding: 11 }}>{detalle.hora_inicio ?? "—"}–{detalle.hora_fin ?? "—"}</td><td style={{ padding: 11 }}>{dinero(detalle.subtotal)}</td></tr>)}
          </tbody></table>
        </section>
        <footer style={{ borderTop: "1px solid #e2e8f0", marginTop: 22, paddingTop: 16, color: "#64748b", fontSize: 13 }}>Emitido: {fecha(pago.comprobante.fechaEmision)}. El comprobante acredita el resultado aprobado del simulador de pagos del sistema.</footer>
      </article>
      <style jsx global>{`@media print { body { background: white !important; } main { padding: 0 !important; background: white !important; } article { max-width: none !important; box-shadow: none !important; border-radius: 0 !important; padding: 12mm !important; } .no-print { display: none !important; } }`}</style>
    </main>
  );
}
