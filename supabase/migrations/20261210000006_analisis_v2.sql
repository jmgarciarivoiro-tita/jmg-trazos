-- jmg-trazos · Análisis v2
-- 1) Validez: qué produjo el chico y qué le dieron hecho (plantillas, recortes, ayuda adulta).
-- 2) Protocolo estandarizado de figura humana ("dibujá una persona entera") para comparar en el tiempo.
-- 3) Referencia orientativa de ítems evolutivos de Koppitz (1968) para 5 y 6 años.
--    Criterio de Koppitz: esperado = presente en 86-100% de los chicos de esa edad; excepcional = 0-15%.
--    Versión simplificada: validar con el manual o con una psicopedagoga antes de sacar conclusiones.
-- 4) Estado de situación por dimensión en cada análisis.

alter table public.ninos
  add column if not exists sexo text check (sexo in ('F','M'));   -- solo para las normas de Koppitz

alter table public.dibujos
  add column if not exists protocolo_estandar boolean not null default false,
  add column if not exists ayuda_adulto text not null default 'no_se'
    check (ayuda_adulto in ('ninguna','parcial','mucha','no_se')),
  add column if not exists material_provisto text;   -- ej. "la remera era un recorte de la seño"

alter table public.analisis
  add column if not exists estado_situacion jsonb not null default '{}',
  add column if not exists koppitz jsonb;

create table if not exists public.koppitz_items (
  id              serial primary key,
  codigo          text not null,
  nombre          text not null,
  tipo            text not null check (tipo in ('esperado','excepcional')),
  edad_min_meses  int  not null,
  edad_max_meses  int  not null,
  sexo            text check (sexo in ('F','M'))      -- null = ambos
);
alter table public.koppitz_items enable row level security;
create policy koppitz_sel on public.koppitz_items for select to authenticated using (true);

insert into public.koppitz_items (codigo, nombre, tipo, edad_min_meses, edad_max_meses, sexo) values
-- Esperados a los 5 años
('cabeza',  'Cabeza',  'esperado', 60, 71, null),
('ojos',    'Ojos',    'esperado', 60, 71, null),
('cuerpo',  'Cuerpo',  'esperado', 60, 71, null),
('piernas', 'Piernas', 'esperado', 60, 71, null),
('nariz',   'Nariz',   'esperado', 60, 71, 'F'),
('boca',    'Boca',    'esperado', 60, 71, 'F'),
-- Esperados a los 6 años
('cabeza',  'Cabeza',  'esperado', 72, 83, null),
('ojos',    'Ojos',    'esperado', 72, 83, null),
('nariz',   'Nariz',   'esperado', 72, 83, null),
('boca',    'Boca',    'esperado', 72, 83, null),
('cuerpo',  'Cuerpo',  'esperado', 72, 83, null),
('piernas', 'Piernas', 'esperado', 72, 83, null),
('brazos',  'Brazos',  'esperado', 72, 83, null),
-- Excepcionales a los 5 y 6 años
('rodilla',               'Rodilla',                      'excepcional', 60, 83, null),
('perfil',                'Perfil',                       'excepcional', 60, 83, null),
('codo',                  'Codo',                         'excepcional', 60, 83, null),
('dos_labios',            'Dos labios',                   'excepcional', 60, 83, null),
('fosas_nasales',         'Fosas nasales',                'excepcional', 60, 83, null),
('proporciones',          'Proporciones adecuadas',       'excepcional', 60, 83, null),
('brazos_hacia_abajo',    'Brazos hacia abajo',           'excepcional', 60, 83, null),
('cuatro_prendas',        'Cuatro o más prendas',         'excepcional', 60, 83, null),
('pies_dos_dimensiones',  'Pies en dos dimensiones',      'excepcional', 60, 83, null);
