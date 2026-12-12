"use client";
import Icon from "@/components/Icon";
import type { EstadoSituacion as ES, Koppitz } from "@/lib/supabase";

const DIMENSIONES: [keyof ES, string][] = [
  ["figura_humana", "Figura humana"],
  ["grafomotricidad", "Grafomotricidad"],
  ["organizacion_espacial", "Organización espacial"],
  ["color", "Color"],
  ["simbolizacion", "Simbolización y relato"],
  ["escritura", "Escritura"],
  ["motricidad_fina", "Motricidad fina"],
  ["formas_y_composicion", "Formas y composición"],
];

const MANUALIDAD_TXT: Record<string, string> = {
  rasgado: "rasgado", recorte_recto: "recorte recto", recorte_curvo: "recorte curvo",
  precortado_por_adulto: "formas precortadas por un adulto", disperso: "disperso", intencional: "intencional",
  organizado: "organizado", bajo: "bajo", medio: "medio", alto: "alto",
};

type Manualidad = {
  recorte: string; pegado: string; respeto_contornos: string; formas_usadas: string[];
  intencion_figurativa: boolean; patron_o_seriacion: boolean;
};

export function ManualidadRef({ m }: { m?: Manualidad }) {
  if (!m) return null;
  const items: string[] = [];
  if (m.recorte !== "no_observable") items.push(`Recorte: ${MANUALIDAD_TXT[m.recorte] ?? m.recorte}`);
  if (m.pegado !== "no_observable") items.push(`Pegado: ${MANUALIDAD_TXT[m.pegado] ?? m.pegado}`);
  if (m.respeto_contornos !== "no_observable") items.push(`Respeto de contornos: ${MANUALIDAD_TXT[m.respeto_contornos]}`);
  if (m.formas_usadas?.length) items.push(`Formas: ${m.formas_usadas.join(", ")}`);
  if (m.intencion_figurativa) items.push("Arma una figura o escena con las formas");
  if (m.patron_o_seriacion) items.push("Sigue un patrón o seriación");
  if (!items.length) return null;
  return (
    <div className="estado">
      <b>Manualidad</b>
      <ul className="clean">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
    </div>
  );
}

const NIVEL: Record<string, { txt: string; pos: number; cls: string }> = {
  inicial: { txt: "Inicial", pos: 1, cls: "n1" },
  en_desarrollo: { txt: "En desarrollo", pos: 2, cls: "n2" },
  acorde: { txt: "Acorde", pos: 3, cls: "n3" },
  avanzado: { txt: "Avanzado", pos: 4, cls: "n4" },
  no_observable: { txt: "Sin datos", pos: 0, cls: "n0" },
};

export function EstadoSituacion({ e }: { e: ES }) {
  return (
    <div className="estado">
      <b>Estado de situación</b>
      <p>{e.resumen}</p>

      <div className="dims">
        {DIMENSIONES.map(([k, titulo]) => {
          const d = e[k] as { nivel: string; observacion: string } | undefined;
          if (!d || d.nivel === "no_observable") return null;
          const n = NIVEL[d.nivel] ?? NIVEL.no_observable;
          return (
            <div key={k} className="dim">
              <div className="row" style={{ justifyContent: "space-between", gap: 6 }}>
                <span>{titulo}</span>
                <span className={`nivel ${n.cls}`}>{n.txt}</span>
              </div>
              <div className="barra" aria-hidden="true">
                {[1, 2, 3, 4].map((i) => <span key={i} className={i <= n.pos ? `on ${n.cls}` : ""} />)}
              </div>
              <p className="muted">{d.observacion}</p>
            </div>
          );
        })}
      </div>

      {e.fortalezas?.length > 0 && (<><b>Fortalezas</b><ul className="clean">{e.fortalezas.map((x, i) => <li key={i}>{x}</li>)}</ul></>)}
      {e.a_observar?.length > 0 && (<><b>Para seguir mirando</b><ul className="clean">{e.a_observar.map((x, i) => <li key={i}>{x}</li>)}</ul></>)}
      {e.limitaciones?.length > 0 && (
        <p className="muted"><b>Límites de esta lectura:</b> {e.limitaciones.join(" · ")}</p>
      )}
    </div>
  );
}

export function KoppitzRef({ k }: { k: Koppitz }) {
  const anios = Math.floor(k.referencia_edad_meses / 12);
  return (
    <div className="estado">
      <b>Figura humana · referencia Koppitz ({anios} años)</b>
      <div className="row" style={{ gap: 6, marginTop: 6 }}>
        {k.esperados.map((x) => (
          <span key={x.codigo} className={`tag ${x.presente ? "ok" : "neu"}`}>
            <Icon n={x.presente ? "check" : "circulo"} className="ic" /> {x.nombre}
            <span style={{ position: "absolute", left: -9999 }}>{x.presente ? "(presente)" : "(no aparece)"}</span>
          </span>
        ))}
      </div>
      {k.excepcionales_presentes.length > 0 && (
        <p>Detalles poco frecuentes para la edad: <b>{k.excepcionales_presentes.map((x) => x.nombre).join(", ")}</b></p>
      )}
      <p className="muted">{k.nota}</p>
    </div>
  );
}
