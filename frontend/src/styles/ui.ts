import type { CSSProperties } from "react";

export const colores = {
  white: "#ffffff",
  emerald: "#1a7a4c",
  emeraldText: "#166534",
  emeraldBg: "#bbf7d0",
  primaryHover: "#006038",
  primaryBg: "#e8f5e9",
  primaryText: "#075f39",
  primaryClaro: "#a7d8b9",
  slate: "#0f172a",
  slateOscuro: "#334155",
  slateClaro: "#64748b",
  slateBorder: "#e2e8f0",
  slateBorderInput: "#cbd5e1",
  slateBadge: "#f1f5f9",
  success: "#166534",
  successBg: "#dcfce8",
  blocked: "#9f1239",
} as const;

const btn: CSSProperties = {
  borderRadius: 10,
  padding: "10px 14px",
  fontWeight: 650,
  cursor: "pointer",
};

export const estilos: Record<string, CSSProperties> = {
  pageBg: { minHeight: "100vh", background: "#f6f8fc", color: colores.slate },
  header: { background: colores.emerald, color: colores.white, padding: "16px 32px", fontWeight: 700 },
  container: { maxWidth: 1320, margin: "0 auto", padding: "30px 32px" },
  btn,
  btnPrimary: { ...btn, border: 0 },
  btnDanger: { ...btn, border: "1px solid #fecaca", background: "#fff1f2", color: colores.blocked },
  alertError: { margin: "16px 0", padding: 12, border: "1px solid #fecaca", borderRadius: 8, background: "#fff1f2", color: colores.blocked },
  alertSuccess: { margin: "16px 0", padding: 12, border: "1px solid #bbf7d0", borderRadius: 8, background: "#ecfdf5", color: colores.success },
  card: { margin: "22px 0", padding: 22, border: "1px solid #e2e8f0", borderRadius: 14, background: colores.white, boxShadow: "0 1px 3px rgba(15,23,42,.05)" },
  label: { color: "#365b47", fontSize: 13 },
  input: { display: "block", width: "100%", padding: "10px 12px", marginTop: 5, border: `1px solid ${colores.slateBorderInput}`, borderRadius: 10, color: colores.slate, background: colores.white },
  tablaContainer: { overflowX: "auto", border: "1px solid #e2e8f0", borderRadius: 14, background: colores.white, boxShadow: "0 1px 3px rgba(15,23,42,.05)" },
  tabla: { width: "100%", borderCollapse: "collapse", minWidth: 900, textAlign: "left" },
  tablaThead: { background: colores.primaryBg, color: colores.primaryText },
  tablaTh: { padding: "12px 14px" },
  tablaTd: { padding: "12px 14px" },
};
