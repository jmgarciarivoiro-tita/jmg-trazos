import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "./globals.css";
import type { ReactNode } from "react";
import Link from "next/link";
import Icon from "@/components/Icon";
import BarraUsuario from "@/components/Tema";
import { SCRIPT_RECARGA, SCRIPT_TEMA } from "@/lib/tema";

export const metadata = { title: "Trazos", description: "Seguimiento del desarrollo gráfico infantil" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_RECARGA }} />
      </head>
      <body>
        <header className="top vidrio">
          <Link href="/ninos/" className="marca-logo">
            <span className="punto"><Icon n="lapiz" /></span> Trazos
          </Link>
          <BarraUsuario />
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
