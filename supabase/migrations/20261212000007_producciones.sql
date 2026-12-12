-- jmg-trazos · Análisis v3: no solo dibujos
-- Pinturas, collages / pegado de formas, láminas para colorear, técnicas guiadas (salpicado, soplado) y mixtas.
-- Cada tipo informa sobre dimensiones distintas: el analizador ajusta qué mira según el tipo.

alter table public.dibujos
  add column if not exists tipo_produccion text not null default 'auto'
    check (tipo_produccion in ('auto','dibujo','pintura','collage','coloreado','tecnica_guiada','mixta','otro')),
  add column if not exists tipo_detectado text,
  add column if not exists fecha_desde_etiqueta boolean not null default false,
  add column if not exists etiqueta_texto text;      -- texto impreso por el jardín (consigna, mes)

alter table public.analisis
  add column if not exists tipo_produccion text;
