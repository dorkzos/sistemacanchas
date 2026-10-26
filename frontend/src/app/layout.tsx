
import type { Metadata } from "next";
import "./globals.css";
import "bootstrap/dist/css/bootstrap.min.css";
import CourtFlowShell from "@/components/layout/CourtFlowShell";

export const metadata: Metadata = {
  title: "CourtFlow | Reservas de canchas",
  description: "Sistema de reservas y gestión de canchas deportivas",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es">
      <body><CourtFlowShell>{children}</CourtFlowShell></body>
    </html>
  );
}
