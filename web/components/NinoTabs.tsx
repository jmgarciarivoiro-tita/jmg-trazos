"use client";
import Link from "next/link";
import Icon from "./Icon";

const TABS = [
  { k: "producciones", href: "/nino/", txt: "Producciones", ic: "galeria" },
  { k: "evolucion", href: "/nino/evolucion/", txt: "Evolución", ic: "grafico" },
  { k: "hitos", href: "/nino/hitos/", txt: "Hitos", ic: "check" },
  { k: "salud", href: "/nino/salud/", txt: "Salud y bienestar", ic: "usuario" },
  { k: "informes", href: "/nino/informes/", txt: "Informes", ic: "texto" },
];

export default function NinoTabs({ id, activo }: { id: string; activo: string }) {
  return (
    <nav className="pestanas" aria-label="Secciones de la ficha">
      {TABS.map((t) => (
        <Link key={t.k} href={`${t.href}?id=${id}`} className={t.k === activo ? "activa" : ""}
          aria-current={t.k === activo ? "page" : undefined}>
          <Icon n={t.ic} /> {t.txt}
        </Link>
      ))}
    </nav>
  );
}
