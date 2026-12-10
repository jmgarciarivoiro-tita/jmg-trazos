-- jmg-trazos · Fase 1 · Esquema base
-- Analogía con CropNDVI: ninos ≈ lotes, dibujos ≈ imágenes, analisis ≈ predicciones con run_id,
-- rubrica_etapas ≈ calendario fenológico por cultivo.

create extension if not exists pgcrypto;

-- ── Familias (multiusuario: Juanma + Magali ven los mismos chicos) ─────────────
create table public.familias (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,
  created_at  timestamptz not null default now()
);

create table public.familia_miembros (
  familia_id  uuid not null references public.familias(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  rol         text not null default 'tutor' check (rol in ('admin','tutor')),
  created_at  timestamptz not null default now(),
  primary key (familia_id, user_id)
);

-- ── ABM de niños (baja lógica con activo=false) ─────────────────────────────────
create table public.ninos (
  id                uuid primary key default gen_random_uuid(),
  familia_id        uuid not null references public.familias(id) on delete cascade,
  nombre            text not null,
  apodo             text,
  fecha_nacimiento  date not null,
  jardin            text,
  sala              text,
  notas             text,
  activo            boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index on public.ninos (familia_id) where activo;

-- ── Rúbrica de etapas gráficas (seed en migración 3) ───────────────────────────
create table public.rubrica_etapas (
  codigo               text primary key,
  nombre               text not null,
  orden                int  not null unique,
  edad_min_meses       int  not null,
  edad_max_meses       int  not null,
  descripcion          text not null,
  indicadores_tipicos  jsonb not null default '[]',
  estimulos            jsonb not null default '[]',
  check (edad_min_meses < edad_max_meses)
);

-- ── Dibujos ────────────────────────────────────────────────────────────────────
create table public.dibujos (
  id            uuid primary key default gen_random_uuid(),
  nino_id       uuid not null references public.ninos(id) on delete cascade,
  familia_id    uuid not null references public.familias(id) on delete cascade,
  fecha_dibujo  date not null default current_date,
  contexto      text not null default 'casa'  check (contexto in ('casa','jardin','otro')),
  consigna      text not null default 'libre' check (consigna in ('libre','figura_humana','familia','copia_formas','otro')),
  relato        text,          -- lo que el chico contó de su dibujo (el dato más valioso)
  storage_path  text not null unique,
  estado        text not null default 'pendiente' check (estado in ('pendiente','procesando','analizado','error')),
  error_msg     text,
  created_by    uuid references auth.users(id) default auth.uid(),
  created_at    timestamptz not null default now()
);
create index on public.dibujos (nino_id, fecha_dibujo desc);

-- ── Análisis (historial: cada corrida guarda run_id, modelo y versión de prompt) ─
create table public.analisis (
  id               uuid primary key default gen_random_uuid(),
  dibujo_id        uuid not null references public.dibujos(id) on delete cascade,
  run_id           uuid not null default gen_random_uuid(),
  modelo           text not null,
  prompt_version   text not null,
  edad_meses       int  not null,
  etapa_estimada   text references public.rubrica_etapas(codigo),
  etapas_esperadas text[] not null default '{}',
  comparacion      text check (comparacion in ('acorde','adelantado','por_debajo_del_rango','indeterminado')),
  puntaje_figura   int,        -- cantidad de detalles de figura humana (estilo Goodenough-Harris, orientativo)
  confianza        numeric(3,2),
  descripcion      text,
  indicadores      jsonb not null default '{}',
  sugerencias      jsonb not null default '[]',
  created_at       timestamptz not null default now()
);
create index on public.analisis (dibujo_id, created_at desc);

-- ── Helpers ────────────────────────────────────────────────────────────────────
create or replace function public.edad_meses(nac date, al date default current_date)
returns int language sql immutable as $$
  select (extract(year from age(al, nac)) * 12 + extract(month from age(al, nac)))::int
$$;

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger ninos_touch before update on public.ninos
  for each row execute function public.touch_updated_at();

-- familia_id del dibujo siempre coincide con la del niño (evita inconsistencias de RLS)
create or replace function public.dibujo_set_familia() returns trigger language plpgsql as $$
begin
  select familia_id into new.familia_id from public.ninos where id = new.nino_id;
  return new;
end $$;

create trigger dibujos_set_familia before insert or update of nino_id on public.dibujos
  for each row execute function public.dibujo_set_familia();

-- ── Vista de evolución: último análisis por dibujo ─────────────────────────────
create or replace view public.v_evolucion with (security_invoker = true) as
select d.nino_id, d.id as dibujo_id, d.fecha_dibujo, d.contexto, d.consigna,
       a.edad_meses, a.etapa_estimada, r.orden as etapa_orden, a.etapas_esperadas,
       a.comparacion, a.puntaje_figura, a.confianza, a.created_at as analizado_at
from public.dibujos d
join lateral (
  select * from public.analisis x where x.dibujo_id = d.id order by x.created_at desc limit 1
) a on true
left join public.rubrica_etapas r on r.codigo = a.etapa_estimada;
