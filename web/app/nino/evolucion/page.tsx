"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import AuthGate from "@/components/AuthGate";
import NinoTabs from "@/components/NinoTabs";
import { edadTexto, supabase, type Analisis, type Dibujo } from "@/lib/supabase";
import { edadCorregida, useNino } from "@/lib/nino";

type Etapa = { codigo: string; nombre: string; orden: number; edad_min_meses: number; edad_max_meses: number };
type Punto = { fecha: string; edad: number; orden: number; protocolo: boolean; etapa: string };

export default function Page() {
  return <Suspense fallback={<p className="muted">Cargando…</p>}><AuthGate>{() => <Evolucion />}</AuthGate></Suspense>;
}

const ultimo = (d: Dibujo): Analisis | undefined =>
  [...(d.analisis ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
const NIVEL_NUM: Record<string, number> = { inicial: 1, en_desarrollo: 2, acorde: 3, avanzado: 4 };
const NIVEL_TXT = ["", "Inicial", "En desarrollo", "Acorde", "Avanzado"];
const DIMS: [string, string][] = [
  ["figura_humana", "Figura humana"], ["grafomotricidad", "Grafomotricidad"], ["organizacion_espacial", "Organización espacial"],
  ["color", "Color"], ["simbolizacion", "Simbolización"], ["escritura", "Escritura"],
  ["motricidad_fina", "Motricidad fina"], ["formas_y_composicion", "Formas y composición"],
];
const semestre = (f: string) => `${f.slice(0, 4)} · ${Number(f.slice(5, 7)) <= 6 ? "1º sem." : "2º sem."}`;

function Evolucion() {
  const id = useSearchParams().get("id") ?? "";
  const { nino } = useNino(id);
  const [dibujos, setDibujos] = useState<Dibujo[]>([]);
  const [etapas, setEtapas] = useState<Etapa[]>([]);

  useEffect(() => {
    if (!id) return;
    supabase.from("dibujos").select("*, analisis(*)").eq("nino_id", id).order("fecha_dibujo").then(({ data }) => setDibujos((data ?? []) as Dibujo[]));
    supabase.from("rubrica_etapas").select("codigo, nombre, orden, edad_min_meses, edad_max_meses").order("orden").then(({ data }) => setEtapas((data ?? []) as Etapa[]));
  }, [id]);

  const porCodigo = useMemo(() => new Map(etapas.map((e) => [e.codigo, e])), [etapas]);
  const puntos: Punto[] = useMemo(() => dibujos.flatMap((d) => {
    const a = ultimo(d); const e = a?.etapa_estimada ? porCodigo.get(a.etapa_estimada) : undefined;
    return a && e ? [{ fecha: d.fecha_dibujo, edad: a.edad_meses, orden: e.orden, protocolo: d.protocolo_estandar, etapa: e.nombre }] : [];
  }), [dibujos, porCodigo]);

  // Hitos gráficos: primera aparición de cada logro en las producciones
  const hitos = useMemo(() => {
    const def: [string, (a: Analisis) => boolean][] = [
      ["Figura humana con tronco", (a) => ["con_tronco", "completa", "perfil_o_movimiento"].includes(String((a.indicadores as any)?.figura_humana?.tipo))],
      ["Dibuja manos o dedos", (a) => ((a.indicadores as any)?.figura_humana?.detalles ?? []).some((x: string) => x === "dedos" || x === "manos")],
      ["Línea de suelo", (a) => !!(a.indicadores as any)?.composicion?.linea_suelo],
      ["Primera escena con relato", (a) => !!(a.indicadores as any)?.composicion?.escena_narrativa],
      ["Copia un cuadrado o un triángulo", (a) => ((a.indicadores as any)?.trazo?.formas_identificables ?? []).some((x: string) => ["cuadrado", "triangulo", "rombo"].includes(x))],
      ["Escribe su nombre sola", (a) => !!(a.indicadores as any)?.escritura?.nombre_propio && !!(a.indicadores as any)?.escritura?.producida_por_el_chico],
      ["Recorta curvas", (a) => (a.indicadores as any)?.manualidad?.recorte === "recorte_curvo"],
      ["Arma figuras con formas", (a) => !!(a.indicadores as any)?.manualidad?.intencion_figurativa],
    ];
    return def.map(([nombre, f]) => {
      const d = dibujos.find((x) => { const a = ultimo(x); return a ? f(a) : false; });
      const a = d ? ultimo(d) : undefined;
      return { nombre, fecha: d?.fecha_dibujo, edad: a?.edad_meses };
    });
  }, [dibujos]);

  // Dimensiones por semestre (promedio del nivel)
  const tabla = useMemo(() => {
    const grupos = new Map<string, Analisis[]>();
    for (const d of dibujos) { const a = ultimo(d); if (!a) continue; const k = semestre(d.fecha_dibujo); grupos.set(k, [...(grupos.get(k) ?? []), a]); }
    return [...grupos.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, as]) => ({
      sem: k, n: as.length,
      dims: Object.fromEntries(DIMS.map(([dk]) => {
        const v = as.map((a) => NIVEL_NUM[(a.estado_situacion as any)?.[dk]?.nivel]).filter(Boolean);
        return [dk, v.length ? Math.round(v.reduce((x, y) => x + y, 0) / v.length) : 0];
      })),
    }));
  }, [dibujos]);

  if (!nino) return <p className="muted">Cargando…</p>;
  const edadHoy = edadCorregida(nino);

  return (
    <>
      <h1 style={{ marginBottom: 4 }}>{nino.apodo || nino.nombre}</h1>
      <p className="muted" style={{ marginTop: 0 }}>{edadTexto(edadHoy)}</p>
      <NinoTabs id={id} activo="evolucion" />

      <div className="card" style={{ marginBottom: 16 }}>
        <h2>Etapa gráfica a lo largo del tiempo</h2>
        {puntos.length === 0
          ? <p className="muted">Todavía no hay producciones con etapa estimada. Los collages, las láminas y las técnicas guiadas no cuentan para este gráfico.</p>
          : <Grafico puntos={puntos} etapas={etapas} edadHoy={edadHoy} />}
        <div className="leyenda" style={{ marginTop: 8 }}>
          <span><i style={{ background: "var(--marca-suave)" }} />Rango esperable para la edad</span>
          <span><i style={{ background: "var(--marca)", borderRadius: "50%" }} />Producción</span>
          <span><i style={{ background: "var(--acento)", borderRadius: "50%" }} />Dibujo con protocolo</span>
        </div>
        <p className="muted chico">Lo que importa es la tendencia de la línea, no un punto suelto. Desde los 11 o 12 años el dibujo deja de reflejar maduración.</p>
      </div>

      <div className="bento">
        <div className="card">
          <h2>Logros gráficos</h2>
          {hitos.map((h) => (
            <div key={h.nombre} className="hito">
              <span>{h.nombre}</span>
              {h.fecha ? <span className="tag ok">{h.fecha} · {edadTexto(h.edad ?? 0)}</span> : <span className="tag">Todavía no</span>}
            </div>
          ))}
        </div>
        <div className="card">
          <h2>Dimensiones por semestre</h2>
          {tabla.length === 0 ? <p className="muted">Sin datos todavía.</p> : (
            <div className="scroll-x">
              <table className="tabla">
                <thead><tr><th>Dimensión</th>{tabla.map((t) => <th key={t.sem}>{t.sem}<br /><span className="chico">{t.n} prod.</span></th>)}</tr></thead>
                <tbody>
                  {DIMS.map(([k, nombre]) => (
                    <tr key={k}><td>{nombre}</td>{tabla.map((t) => {
                      const v = t.dims[k];
                      return <td key={t.sem}>{v ? <span className={`nivel n${v}`}>{NIVEL_TXT[v]}</span> : <span className="muted">—</span>}</td>;
                    })}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function Grafico({ puntos, etapas, edadHoy }: { puntos: Punto[]; etapas: Etapa[]; edadHoy: number }) {
  const W = 900, H = 340, L = 150, R = 20, T = 16, B = 36;
  const edades = puntos.map((p) => p.edad);
  const x0 = Math.max(0, Math.min(...edades, edadHoy) - 6);
  const x1 = Math.max(x0 + 24, Math.max(...edades, edadHoy) + 6);
  const maxOrden = Math.max(7, ...etapas.filter((e) => e.edad_min_meses <= x1).map((e) => e.orden));
  const X = (m: number) => L + ((m - x0) / (x1 - x0)) * (W - L - R);
  const Y = (o: number) => T + ((maxOrden + 0.5 - o) / maxOrden) * (H - T - B);

  // Banda esperable: etapas cuyo rango de edad contiene cada mes
  const arriba: string[] = [], abajo: string[] = [];
  for (let m = x0; m <= x1; m++) {
    const es = etapas.filter((e) => m >= e.edad_min_meses && m <= e.edad_max_meses);
    if (!es.length) continue;
    arriba.push(`${X(m)},${Y(Math.max(...es.map((e) => e.orden)) + 0.4)}`);
    abajo.unshift(`${X(m)},${Y(Math.min(...es.map((e) => e.orden)) - 0.4)}`);
  }
  // Tendencia: mediana móvil de 3
  const ord = [...puntos].sort((a, b) => a.edad - b.edad);
  const tend = ord.map((p, i) => {
    const v = ord.slice(Math.max(0, i - 1), i + 2).map((q) => q.orden).sort((a, b) => a - b);
    return `${X(p.edad)},${Y(v[Math.floor(v.length / 2)])}`;
  });
  const ticks: number[] = []; for (let m = Math.ceil(x0 / 6) * 6; m <= x1; m += 6) ticks.push(m);

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Etapa gráfica según la edad">
      {arriba.length > 1 && <polygon className="banda" points={[...arriba, ...abajo].join(" ")} />}
      {etapas.filter((e) => e.orden <= maxOrden).map((e) => (
        <g key={e.codigo}>
          <line className="eje" x1={L} x2={W - R} y1={Y(e.orden)} y2={Y(e.orden)} strokeDasharray="2 4" />
          <text className="txt" x={L - 8} y={Y(e.orden) + 4} textAnchor="end">{e.nombre.replace(" (renacuajo)", "")}</text>
        </g>
      ))}
      {ticks.map((m) => (
        <g key={m}>
          <line className="eje" x1={X(m)} x2={X(m)} y1={H - B} y2={H - B + 5} />
          <text className="txt" x={X(m)} y={H - B + 18} textAnchor="middle">{m % 12 === 0 ? `${m / 12} años` : `${Math.floor(m / 12)}a ${m % 12}m`}</text>
        </g>
      ))}
      <line className="eje" x1={X(edadHoy)} x2={X(edadHoy)} y1={T} y2={H - B} strokeDasharray="4 3" />
      <text className="txt" x={X(edadHoy) + 4} y={T + 10}>hoy</text>
      {tend.length > 1 && <polyline className="linea" points={tend.join(" ")} />}
      {puntos.map((p, i) => (
        <circle key={i} className={`punto${p.protocolo ? " proto" : ""}`} cx={X(p.edad)} cy={Y(p.orden)} r={6}>
          <title>{`${p.fecha} · ${p.etapa}${p.protocolo ? " · protocolo" : ""}`}</title>
        </circle>
      ))}
    </svg>
  );
}
