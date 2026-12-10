import "./globals.css";
import type { ReactNode } from "react";
import Link from "next/link";

export const metadata = { title: "Trazos", description: "Seguimiento del desarrollo gráfico infantil" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>
        <header className="top"><Link href="/ninos/">✏️ Trazos</Link></header>
        <main>{children}</main>
      </body>
    </html>
  );
}
