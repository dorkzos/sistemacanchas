"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { API_URL } from "@/services/api";

type ReportKind = "reservas" | "pagos" | "canchas";
type ReportRow = Record<string, unknown>;
type DateRange = { desde: string; hasta: string };
type ReportColumn = { key: string; label: string; format?: "date" | "count" | "currency" | "status" };
type LoadedReport = {
  kind: ReportKind;
  desde: string;
  hasta: string;
  generadoEn?: string;
  rango?: DateRange;
  filas: ReportRow[];
  mensaje?: string;
};

const REPORTS: Record<ReportKind, { label: string; title: string; columns: ReportColumn[]; empty: string }> = {
  reservas: {
    label: "Reservas por fecha",
    title: "Reporte de reservas",
    columns: [
      { key: "fecha", label: "Fecha", format: "date" },
      { key: "cantidad", label: "Reservas", format: "count" },
    ],
    empty: "No se recibieron filas de reservas para el período seleccionado.",
  },
  pagos: {
    label: "Pagos por estado",
    title: "Reporte de pagos",
    columns: [
      { key: "estado", label: "Estado", format: "status" },
      { key: "cantidad", label: "Operaciones", format: "count" },
      { key: "monto", label: "Monto", format: "currency" },
    ],
    empty: "No se recibieron filas de pagos para el período seleccionado.",
  },
  canchas: {
    label: "Uso de canchas",
    title: "Reporte de uso de canchas",
    columns: [
      { key: "cancha", label: "Cancha" },
      { key: "reservas", label: "Reservas", format: "count" },
      { key: "ingresos", label: "Ingresos", format: "currency" },
    ],
    empty: "No se recibieron filas de uso de canchas para el período seleccionado.",
  },
};

function defaultRange(): DateRange {
  const hastaDate = new Date();
  const desdeDate = new Date(hastaDate);
  desdeDate.setUTCDate(desdeDate.getUTCDate() - 30);
  return { desde: desdeDate.toISOString().slice(0, 10), hasta: hastaDate.toISOString().slice(0, 10) };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function reportRows(value: unknown): ReportRow[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function formatDate(value: unknown): string {
  if (typeof value !== "string" || !value) return "—";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("es-BO", { dateStyle: "medium" }).format(date);
}

function formatCell(value: unknown, format?: ReportColumn["format"]): string {
  if (value === null || value === undefined || value === "") return "—";
  if (format === "date") return formatDate(value);
  if (format === "status" && typeof value === "string") {
    return value.toLocaleLowerCase("es-BO").replace(/(^|[_\s-])\p{L}/gu, (letter) => letter.toLocaleUpperCase("es-BO"));
  }
  if ((format === "count" || format === "currency") && (typeof value === "number" || typeof value === "string")) {
    const number = Number(value);
    if (!Number.isFinite(number)) return String(value);
    return format === "currency"
      ? new Intl.NumberFormat("es-BO", { style: "currency", currency: "BOB", maximumFractionDigits: 2 }).format(number)
      : new Intl.NumberFormat("es-BO", { maximumFractionDigits: 0 }).format(number);
  }
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function describeApiError(payload: unknown, fallback: string): string {
  if (isRecord(payload)) {
    const message = payload.message;
    if (typeof message === "string") return message;
    if (Array.isArray(message) && message.every((part) => typeof part === "string")) return message.join(" · ");
  }
  return typeof payload === "string" && payload.trim() ? payload : fallback;
}

function escapeCsv(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[\s]*[=+@\-]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export default function ReportesPage() {
  const [range, setRange] = useState(() => {
    const initial = defaultRange();
    return { draft: initial, applied: initial };
  });
  const [kind, setKind] = useState<ReportKind>("reservas");
  const [report, setReport] = useState<LoadedReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [validationError, setValidationError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadReport() {
      setLoading(true);
      setError("");
      try {
        const url = new URL(`${API_URL.replace(/\/$/, "")}/reportes/${kind}`);
        url.searchParams.set("desde", range.applied.desde);
        url.searchParams.set("hasta", range.applied.hasta);
        const token = window.localStorage.getItem("access_token") ?? window.localStorage.getItem("token");
        const headers = new Headers();
        if (token) headers.set("Authorization", `Bearer ${token}`);

        const response = await fetch(url, { headers, cache: "no-store", signal: controller.signal });
        const bodyText = await response.text();
        let payload: unknown = bodyText;
        if (bodyText) {
          try {
            payload = JSON.parse(bodyText) as unknown;
          } catch {
            payload = bodyText;
          }
        }
        if (!response.ok) throw new Error(describeApiError(payload, `No se pudo cargar el reporte (${response.status}).`));
        if (!isRecord(payload) || !isRecord(payload.contenido)) {
          throw new Error("La API respondió con un formato de reporte no reconocido.");
        }

        const contenido = payload.contenido;
        const rangoRespuesta = isRecord(contenido.rango) ? contenido.rango : undefined;
        setReport({
          kind,
          desde: range.applied.desde,
          hasta: range.applied.hasta,
          generadoEn: typeof payload.generadoEn === "string" ? payload.generadoEn : undefined,
          rango: rangoRespuesta
            ? {
                desde: typeof rangoRespuesta.desde === "string" ? rangoRespuesta.desde : "",
                hasta: typeof rangoRespuesta.hasta === "string" ? rangoRespuesta.hasta : "",
              }
            : undefined,
          filas: reportRows(contenido.datos),
          mensaje: typeof contenido.mensaje === "string" ? contenido.mensaje : undefined,
        });
      } catch (loadError) {
        if (controller.signal.aborted) return;
        setReport(null);
        setError(loadError instanceof TypeError
          ? "No se pudo conectar con el servidor. Comprueba que el backend esté iniciado."
          : loadError instanceof Error ? loadError.message : "Ocurrió un error al generar el reporte.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadReport();
    return () => controller.abort();
  }, [kind, range.applied.desde, range.applied.hasta, retryKey]);

  const currentReport = report?.kind === kind
    && report.desde === range.applied.desde
    && report.hasta === range.applied.hasta
    ? report
    : null;
  const definition = REPORTS[kind];

  function generateReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!range.draft.desde || !range.draft.hasta) {
      setValidationError("Selecciona una fecha inicial y una fecha final.");
      return;
    }
    if (range.draft.desde > range.draft.hasta) {
      setValidationError("La fecha inicial no puede ser posterior a la fecha final.");
      return;
    }
    setValidationError("");
    setRange((current) => ({ ...current, applied: current.draft }));
    setRetryKey((current) => current + 1);
  }

  function exportCsv() {
    if (!currentReport?.filas.length) return;
    const columns = REPORTS[kind].columns;
    const lines = [
      columns.map((column) => escapeCsv(column.label)).join(","),
      ...currentReport.filas.map((row) => columns.map((column) => escapeCsv(row[column.key])).join(",")),
    ];
    const file = new Blob([`\uFEFF${lines.join("\r\n")}`], { type: "text/csv;charset=utf-8" });
    const objectUrl = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `reporte-${kind}-${currentReport.desde}-${currentReport.hasta}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  }

  const buttonStyle = {
    border: "1px solid #157347",
    borderRadius: 8,
    background: "#198754",
    color: "#fff",
    fontWeight: 650,
    padding: "10px 16px",
    cursor: loading ? "wait" as const : "pointer" as const,
  };
  const fieldStyle = {
    display: "block",
    width: "100%",
    minHeight: 42,
    marginTop: 6,
    border: "1px solid #cbd5d1",
    borderRadius: 8,
    background: "#fff",
    color: "#173525",
    padding: "8px 10px",
    font: "inherit",
  };

  return (
    <main style={{ minHeight: "100vh", background: "#f3f8f5", color: "#173525" }}>
      <header style={{ background: "#198754", color: "white", padding: "16px clamp(16px, 4vw, 40px)", fontWeight: 700, fontSize: "1.15rem" }}>
        Sistema de Gestión de Canchas
      </header>
      <div style={{ width: "min(1120px, calc(100% - 32px))", margin: "0 auto", padding: "28px 0 48px" }}>
        <Link href="/portal" style={{ color: "#146c43", textDecoration: "none", fontWeight: 600 }}>← Volver al portal</Link>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "end", justifyContent: "space-between", gap: 12, margin: "18px 0 20px" }}>
          <div>
            <h1 style={{ fontSize: "clamp(1.55rem, 4vw, 2rem)", margin: "0 0 6px", color: "#173525" }}>Reportes operativos</h1>
            <p style={{ color: "#5d7065", margin: 0 }}>Consulta información devuelta por los reportes de reservas, pagos y uso de canchas.</p>
          </div>
        </div>

        <form onSubmit={generateReport} style={{ background: "#fff", border: "1px solid #dce9e0", borderRadius: 12, padding: "18px clamp(14px, 3vw, 24px)", boxShadow: "0 2px 8px rgba(20, 83, 45, .05)" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 205px), 1fr))", gap: 14, alignItems: "end" }}>
            <label style={{ color: "#294737", fontWeight: 600 }}>
              Tipo de reporte
              <select value={kind} onChange={(event) => setKind(event.target.value as ReportKind)} style={fieldStyle}>
                {(Object.keys(REPORTS) as ReportKind[]).map((reportKind) => <option key={reportKind} value={reportKind}>{REPORTS[reportKind].label}</option>)}
              </select>
            </label>
            <label style={{ color: "#294737", fontWeight: 600 }}>
              Desde
              <input type="date" value={range.draft.desde} onChange={(event) => setRange((current) => ({ ...current, draft: { ...current.draft, desde: event.target.value } }))} style={fieldStyle} />
            </label>
            <label style={{ color: "#294737", fontWeight: 600 }}>
              Hasta
              <input type="date" value={range.draft.hasta} onChange={(event) => setRange((current) => ({ ...current, draft: { ...current.draft, hasta: event.target.value } }))} style={fieldStyle} />
            </label>
            <button type="submit" disabled={loading} style={{ ...buttonStyle, opacity: loading ? 0.72 : 1 }}>
              {loading ? "Generando…" : "Generar reporte"}
            </button>
          </div>
          {validationError && <p role="alert" style={{ margin: "12px 0 0", color: "#a12d25" }}>{validationError}</p>}
        </form>

        {error && (
          <div role="alert" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, background: "#fff2f0", border: "1px solid #f1c5bf", color: "#8d2b23", padding: "13px 16px", borderRadius: 10, marginTop: 18 }}>
            <span>{error}</span>
            <button type="button" onClick={() => setRetryKey((current) => current + 1)} style={{ ...buttonStyle, background: "#fff", color: "#146c43" }}>Reintentar</button>
          </div>
        )}

        <section aria-labelledby="report-title" style={{ marginTop: 20, background: "#fff", border: "1px solid #dce9e0", borderRadius: 12, boxShadow: "0 2px 8px rgba(20, 83, 45, .05)" }}>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 14, padding: "18px clamp(14px, 3vw, 24px)", borderBottom: "1px solid #e4eee7" }}>
            <div>
              <h2 id="report-title" style={{ margin: 0, fontSize: "1.2rem", color: "#173525" }}>{definition.title}</h2>
              {currentReport?.rango && <p style={{ margin: "6px 0 0", color: "#64756b", fontSize: ".92rem" }}>Período informado: {formatDate(currentReport.rango.desde)} – {formatDate(currentReport.rango.hasta)}</p>}
              {currentReport?.generadoEn && <p style={{ margin: "4px 0 0", color: "#64756b", fontSize: ".88rem" }}>Generado: {formatDate(currentReport.generadoEn)}</p>}
            </div>
            <button type="button" onClick={exportCsv} disabled={loading || !currentReport?.filas.length} style={{ ...buttonStyle, background: "#fff", color: "#146c43", opacity: loading || !currentReport?.filas.length ? 0.55 : 1, cursor: loading || !currentReport?.filas.length ? "not-allowed" : "pointer" }}>
              Descargar CSV
            </button>
          </div>

          {loading ? (
            <div role="status" aria-live="polite" style={{ padding: 28, color: "#64756b" }}>Cargando datos del reporte…</div>
          ) : currentReport?.filas.length ? (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", minWidth: 440, borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: "#edf7f0", textAlign: "left" }}>
                    {definition.columns.map((column) => <th key={column.key} scope="col" style={{ padding: "13px 16px", color: "#14532d", whiteSpace: "nowrap", fontSize: ".9rem" }}>{column.label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {currentReport.filas.map((row, index) => (
                    <tr key={`${kind}-${index}`} style={{ borderTop: "1px solid #e5ece7" }}>
                      {definition.columns.map((column) => <td key={column.key} style={{ padding: "13px 16px", color: "#33483b", fontVariantNumeric: column.format === "count" || column.format === "currency" ? "tabular-nums" : "normal" }}>{formatCell(row[column.key], column.format)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : !error ? (
            <p style={{ padding: "22px 24px", margin: 0, color: "#64756b" }}>{currentReport?.mensaje ?? definition.empty}</p>
          ) : null}
        </section>
        <p style={{ color: "#718077", fontSize: ".86rem", margin: "12px 2px 0" }}>La descarga CSV incluye solo las filas recibidas para el tipo de reporte y período seleccionados.</p>
      </div>
    </main>
  );
}
