// Íconos de trazo fino (1.8 px), sin dependencias.
const P: Record<string, string> = {
  lapiz: "M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4",
  camara: "M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  galeria: "M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M15 9.5a1.5 1.5 0 1 0 0-.01",
  carpeta: "M3 7h6l2 2h10v10H3zM3 7V5h6l2 2",
  mic: "M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zM6 11a6 6 0 0 0 12 0M12 17v4",
  texto: "M5 6h14M5 12h14M5 18h9",
  mas: "M12 5v14M5 12h14",
  editar: "M4 20h4L18 10l-4-4L4 16zM13 7l4 4",
  recargar: "M20 12a8 8 0 1 1-2.3-5.7M20 4v4h-4",
  sol: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  luna: "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z",
  salir: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",
  cerrar: "M6 6l12 12M18 6L6 18",
  stop: "M7 7h10v10H7z",
  check: "M5 12l5 5 9-10",
  circulo: "M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14z",
  etiqueta: "M3 12V4h8l10 10-8 8L3 12zM7.5 8.5h.01",
  usuario: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  baja: "M6 7h12M9 7V4h6v3M8 7l1 13h6l1-13",
  flecha: "M15 6l-6 6 6 6",
  grafico: "M4 20V10M10 20V4M16 20v-7M22 20H2",
};

export default function Icon({ n, className = "ic" }: { n: keyof typeof P | string; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[n] ?? ""} />
    </svg>
  );
}
