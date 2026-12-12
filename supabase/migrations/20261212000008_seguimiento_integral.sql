-- jmg-trazos · v4 · Seguimiento integral del desarrollo
-- Integra cinco fuentes en un informe por período:
--   1) Producciones plásticas (análisis existentes)
--   2) Hitos del desarrollo CDC "Learn the Signs. Act Early." (revisión 2022): conductas que el 75 % o más de los
--      chicos logra a esa edad; si alguno no aparece, la indicación es hablar con el pediatra.
--   3) Salud: controles pediátricos, visión, audición, crecimiento (percentiles los informa el pediatra).
--   4) Bienestar: registro breve de sueño, juego, ánimo y novedades (contexto, no diagnóstico).
--   5) Evaluaciones externas: informes del jardín, psicopedagogía, fonoaudiología, etc.
-- Las señales salen de reglas fijas (función generar-informe, reglas.ts), nunca del criterio del modelo.

-- ── Datos de contexto del niño ───────────────────────────────────────────────
alter table public.ninos
  add column if not exists semanas_gestacion int check (semanas_gestacion between 22 and 44),  -- prematurez: edad corregida hasta 24 meses
  add column if not exists lateralidad text check (lateralidad in ('diestra','zurda','ambidiestra','no_definida')),
  add column if not exists idiomas text,               -- ej. "español en casa, italiano en la escuela"
  add column if not exists contexto_relevante text;    -- lo que la familia considere útil (mudanza, hermano, etc.)

-- ── Rúbrica: etapas posteriores (el dibujo deja de ser indicador de maduración) ─
insert into public.rubrica_etapas (codigo, nombre, orden, edad_min_meses, edad_max_meses, descripcion, indicadores_tipicos, estimulos) values
('pseudonaturalista', 'Pseudonaturalista', 8, 132, 168,
 'Busca el realismo y se vuelve crítico con su propio dibujo. Desde acá el dibujo refleja interés y práctica más que maduración.',
 '["perspectiva","sombreado","proporción realista","autocrítica fuerte","abandono del dibujo espontáneo"]',
 '["talleres o técnicas nuevas si le interesa","valorar el proceso y la expresión personal","no forzar si dejó de dibujar"]'),
('expresion_adolescente', 'Expresión adolescente', 9, 156, 228,
 'El dibujo pasa a ser elección: arte, diseño, cómic o nada. Se registra como portfolio creativo, no como evaluación del desarrollo.',
 '["estilo propio","temas de interés personal","uso de medios digitales"]',
 '["acompañar sus intereses creativos","portfolio de lo que elija compartir"]')
on conflict (codigo) do nothing;

-- ── Hitos del desarrollo (catálogo CDC + registro por niño) ─────────────────
create table if not exists public.hitos_catalogo (
  codigo      text primary key,
  edad_meses  int  not null,          -- edad a la que el 75 %+ lo logra
  dominio     text not null check (dominio in ('social_emocional','lenguaje','cognitivo','motor')),
  descripcion text not null,
  fuente      text not null default 'CDC Learn the Signs. Act Early. (2022)',
  orden       int  not null default 0
);

create table if not exists public.hitos_registro (
  nino_id     uuid not null references public.ninos(id) on delete cascade,
  hito        text not null references public.hitos_catalogo(codigo),
  estado      text not null check (estado in ('logrado','en_proceso','no_aun','no_se')),
  fecha       date not null default current_date,
  nota        text,
  updated_at  timestamptz not null default now(),
  primary key (nino_id, hito)
);

-- Pérdida de habilidades: según el CDC, siempre amerita consultar. Se registra aparte.
create table if not exists public.perdidas_habilidad (
  id          uuid primary key default gen_random_uuid(),
  nino_id     uuid not null references public.ninos(id) on delete cascade,
  fecha       date not null default current_date,
  descripcion text not null,
  consultado  boolean not null default false,
  created_at  timestamptz not null default now()
);

-- ── Salud ────────────────────────────────────────────────────────────────────
create table if not exists public.controles_salud (
  id               uuid primary key default gen_random_uuid(),
  nino_id          uuid not null references public.ninos(id) on delete cascade,
  fecha            date not null,
  tipo             text not null check (tipo in ('pediatrico','vision','audicion','odontologico','fonoaudiologia','psicopedagogia','neurologia','otro')),
  resultado        text not null default 'normal' check (resultado in ('normal','seguimiento','tratamiento','derivacion')),
  peso_kg          numeric(5,2),
  talla_cm         numeric(5,1),
  percentil_peso   int check (percentil_peso between 0 and 100),
  percentil_talla  int check (percentil_talla between 0 and 100),
  usa_anteojos     boolean,
  profesional      text,
  notas            text,
  created_at       timestamptz not null default now()
);
create index if not exists controles_nino on public.controles_salud (nino_id, fecha desc);

-- ── Bienestar (registro breve, cuando la familia quiera) ─────────────────────
create table if not exists public.bienestar (
  id          uuid primary key default gen_random_uuid(),
  nino_id     uuid not null references public.ninos(id) on delete cascade,
  fecha       date not null default current_date,
  sueno       text check (sueno in ('bien','regular','mal')),
  juego       text check (juego in ('con_otros','sola','poco')),
  animo       text check (animo in ('contenta','cambiante','triste_o_irritable')),
  novedades   text,          -- cambios en casa, en el jardín, algo que contó
  created_at  timestamptz not null default now()
);
create index if not exists bienestar_nino on public.bienestar (nino_id, fecha desc);

-- ── Evaluaciones externas (informes del jardín, profesionales, cuestionarios oficiales) ─
create table if not exists public.evaluaciones_externas (
  id          uuid primary key default gen_random_uuid(),
  nino_id     uuid not null references public.ninos(id) on delete cascade,
  fecha       date not null,
  fuente      text not null,          -- ej. "Informe del jardín 2º trimestre", "SDQ (versión oficial)"
  resumen     text not null,
  puntaje     text,                   -- si el instrumento da uno
  created_at  timestamptz not null default now()
);

-- ── Informes por período ─────────────────────────────────────────────────────
create table if not exists public.informes (
  id               uuid primary key default gen_random_uuid(),
  nino_id          uuid not null references public.ninos(id) on delete cascade,
  periodo_desde    date not null,
  periodo_hasta    date not null,
  edad_meses       int  not null,
  nivel            text not null check (nivel in ('datos_insuficientes','acorde','estimular','acompanar','consultar')),
  senales          jsonb not null default '[]',   -- [{regla, nivel, titulo, detalle, evidencia}]
  metricas         jsonb not null default '{}',   -- tendencias, conteos, hitos, salud
  resumen          text,
  plan             jsonb not null default '[]',   -- actividades sugeridas para el próximo período
  para_conversar   jsonb not null default '[]',   -- preguntas para la pediatra / la seño
  modelo           text,
  reglas_version   text not null,
  created_at       timestamptz not null default now()
);
create index if not exists informes_nino on public.informes (nino_id, periodo_hasta desc);

-- ── RLS: todo por familia, a través del niño ─────────────────────────────────
create or replace function public.es_miembro_nino(nid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from ninos n join familia_miembros m on m.familia_id = n.familia_id
                 where n.id = nid and m.user_id = auth.uid())
$$;
revoke execute on function public.es_miembro_nino(uuid) from public, anon;
grant execute on function public.es_miembro_nino(uuid) to authenticated, service_role;

alter table public.hitos_catalogo        enable row level security;
alter table public.hitos_registro        enable row level security;
alter table public.perdidas_habilidad    enable row level security;
alter table public.controles_salud       enable row level security;
alter table public.bienestar             enable row level security;
alter table public.evaluaciones_externas enable row level security;
alter table public.informes              enable row level security;

create policy hitos_cat_sel on public.hitos_catalogo for select to authenticated using (true);
create policy hitos_reg_all on public.hitos_registro for all using (public.es_miembro_nino(nino_id)) with check (public.es_miembro_nino(nino_id));
create policy perdidas_all  on public.perdidas_habilidad for all using (public.es_miembro_nino(nino_id)) with check (public.es_miembro_nino(nino_id));
create policy controles_all on public.controles_salud for all using (public.es_miembro_nino(nino_id)) with check (public.es_miembro_nino(nino_id));
create policy bienestar_all on public.bienestar for all using (public.es_miembro_nino(nino_id)) with check (public.es_miembro_nino(nino_id));
create policy evalext_all   on public.evaluaciones_externas for all using (public.es_miembro_nino(nino_id)) with check (public.es_miembro_nino(nino_id));
create policy informes_sel  on public.informes for select using (public.es_miembro_nino(nino_id));
-- los informes los escribe la Edge Function con service_role

-- ── Catálogo de hitos CDC (3, 4 y 5 años), traducción fiel ───────────────────
insert into public.hitos_catalogo (codigo, edad_meses, dominio, descripcion, orden) values
('36_se_calma',      36, 'social_emocional', 'Se calma dentro de los 10 minutos después de que te vas (por ejemplo, al dejarla en el jardín)', 1),
('36_juega_otros',   36, 'social_emocional', 'Se fija en otros chicos y se suma a jugar con ellos', 2),
('36_conversa_2',    36, 'lenguaje', 'Conversa con vos con al menos dos intercambios de ida y vuelta', 3),
('36_pregunta',      36, 'lenguaje', 'Hace preguntas con "quién", "qué", "dónde" o "por qué"', 4),
('36_accion_libro',  36, 'lenguaje', 'Dice qué acción pasa en una imagen o libro cuando se le pregunta ("corriendo", "comiendo")', 5),
('36_dice_nombre',   36, 'lenguaje', 'Dice su nombre cuando se le pregunta', 6),
('36_se_entiende',   36, 'lenguaje', 'Habla lo bastante claro para que otros la entiendan la mayoría de las veces', 7),
('36_circulo',       36, 'cognitivo', 'Dibuja un círculo cuando le mostrás cómo', 8),
('36_evita_calor',   36, 'cognitivo', 'Evita tocar objetos calientes (como la cocina) cuando le avisás', 9),
('36_ensarta',       36, 'motor', 'Ensarta objetos (cuentas grandes, fideos)', 10),
('36_se_viste',      36, 'motor', 'Se pone sola algo de ropa (pantalón suelto, campera)', 11),
('36_tenedor',       36, 'motor', 'Usa el tenedor', 12),

('48_juego_simb',    48, 'social_emocional', 'Juega a ser otra cosa (maestra, superhéroe, perro)', 1),
('48_pide_jugar',    48, 'social_emocional', 'Pide ir a jugar con otros chicos si no hay ninguno cerca', 2),
('48_consuela',      48, 'social_emocional', 'Consuela a otros que están lastimados o tristes', 3),
('48_evita_peligro', 48, 'social_emocional', 'Evita peligros (por ejemplo, no salta desde alturas en la plaza)', 4),
('48_ayudante',      48, 'social_emocional', 'Le gusta ser "ayudante"', 5),
('48_adapta',        48, 'social_emocional', 'Cambia su comportamiento según el lugar (biblioteca, plaza, templo)', 6),
('48_frases_4',      48, 'lenguaje', 'Dice oraciones de cuatro o más palabras', 7),
('48_canciones',     48, 'lenguaje', 'Dice algunas palabras de una canción, cuento o rima', 8),
('48_cuenta_dia',    48, 'lenguaje', 'Cuenta al menos una cosa que le pasó en el día', 9),
('48_para_que',      48, 'lenguaje', 'Responde preguntas simples como "¿para qué sirve un abrigo?" o "¿para qué sirve un crayón?"', 10),
('48_colores',       48, 'cognitivo', 'Nombra algunos colores de objetos', 11),
('48_que_sigue',     48, 'cognitivo', 'Dice qué viene después en un cuento conocido', 12),
('48_dibuja_3',      48, 'cognitivo', 'Dibuja una persona con tres o más partes del cuerpo', 13),
('48_atrapa',        48, 'motor', 'Atrapa una pelota grande la mayoría de las veces', 14),
('48_se_sirve',      48, 'motor', 'Se sirve comida o agua, con supervisión', 15),
('48_desabrocha',    48, 'motor', 'Desabrocha algunos botones', 16),
('48_pinza',         48, 'motor', 'Agarra el crayón o lápiz entre los dedos y el pulgar (no con el puño)', 17),

('60_reglas',        60, 'social_emocional', 'Sigue reglas o respeta turnos cuando juega con otros chicos', 1),
('60_actua',         60, 'social_emocional', 'Canta, baila o actúa para vos', 2),
('60_tareas',        60, 'social_emocional', 'Hace tareas simples en casa (juntar medias, levantar la mesa)', 3),
('60_relato_2',      60, 'lenguaje', 'Cuenta una historia que escuchó o inventó con al menos dos hechos', 4),
('60_preg_cuento',   60, 'lenguaje', 'Responde preguntas simples sobre un cuento después de leerlo o contarlo', 5),
('60_conversa_3',    60, 'lenguaje', 'Sostiene una conversación con más de tres intercambios de ida y vuelta', 6),
('60_rimas',         60, 'lenguaje', 'Usa o reconoce rimas simples (gato-pato, sol-col)', 7),
('60_cuenta_10',     60, 'cognitivo', 'Cuenta hasta 10', 8),
('60_numeros',       60, 'cognitivo', 'Nombra algunos números entre 1 y 5 cuando se los señalás', 9),
('60_tiempo',        60, 'cognitivo', 'Usa palabras de tiempo ("ayer", "mañana", "a la mañana", "a la noche")', 10),
('60_atencion',      60, 'cognitivo', 'Presta atención de 5 a 10 minutos en una actividad (sin pantallas)', 11),
('60_letras_nombre', 60, 'cognitivo', 'Escribe algunas letras de su nombre', 12),
('60_nombra_letras', 60, 'cognitivo', 'Nombra algunas letras cuando se las señalás', 13),
('60_abrocha',       60, 'motor', 'Abrocha algunos botones', 14),
('60_salta_pie',     60, 'motor', 'Salta en un pie', 15)
on conflict (codigo) do update set descripcion = excluded.descripcion, dominio = excluded.dominio,
  edad_meses = excluded.edad_meses, orden = excluded.orden;
