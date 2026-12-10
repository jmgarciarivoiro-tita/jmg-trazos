-- jmg-trazos · Fase 1 · Seguridad: RLS por familia + bucket privado

create or replace function public.es_miembro(fid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from familia_miembros where familia_id = fid and user_id = auth.uid())
$$;

alter table public.familias         enable row level security;
alter table public.familia_miembros enable row level security;
alter table public.ninos            enable row level security;
alter table public.dibujos          enable row level security;
alter table public.analisis         enable row level security;
alter table public.rubrica_etapas   enable row level security;

create policy familias_sel on public.familias for select using (public.es_miembro(id));
create policy miembros_sel on public.familia_miembros for select using (public.es_miembro(familia_id));

create policy ninos_all on public.ninos for all
  using (public.es_miembro(familia_id)) with check (public.es_miembro(familia_id));

create policy dibujos_all on public.dibujos for all
  using (public.es_miembro(familia_id)) with check (public.es_miembro(familia_id));

-- análisis: solo lectura desde la app; los escribe la Edge Function con service_role
create policy analisis_sel on public.analisis for select
  using (exists (select 1 from public.dibujos d where d.id = dibujo_id and public.es_miembro(d.familia_id)));

create policy rubrica_sel on public.rubrica_etapas for select to authenticated using (true);

-- ── RPCs de alta de familia e invitación ───────────────────────────────────────
create or replace function public.crear_familia(p_nombre text)
returns uuid language plpgsql security definer set search_path = public as $$
declare fid uuid;
begin
  if auth.uid() is null then raise exception 'no autenticado'; end if;
  insert into familias(nombre) values (p_nombre) returning id into fid;
  insert into familia_miembros(familia_id, user_id, rol) values (fid, auth.uid(), 'admin');
  return fid;
end $$;

-- Suma a otro adulto (ej. Magali) por email; tiene que haberse logueado al menos una vez
create or replace function public.invitar_miembro(p_familia uuid, p_email text)
returns void language plpgsql security definer set search_path = public, auth as $$
declare uid uuid;
begin
  if not exists (select 1 from familia_miembros
                 where familia_id = p_familia and user_id = auth.uid() and rol = 'admin') then
    raise exception 'solo un admin de la familia puede invitar';
  end if;
  select id into uid from auth.users where lower(email) = lower(p_email);
  if uid is null then raise exception 'ese email todavía no ingresó a la app'; end if;
  insert into familia_miembros(familia_id, user_id) values (p_familia, uid) on conflict do nothing;
end $$;

revoke execute on function public.crear_familia(text)          from anon;
revoke execute on function public.invitar_miembro(uuid, text)  from anon;

-- ── Storage: bucket privado, path = {familia_id}/{nino_id}/{uuid}.jpg ──────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dibujos', 'dibujos', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy dibujos_obj_sel on storage.objects for select to authenticated
  using (bucket_id = 'dibujos' and public.es_miembro((storage.foldername(name))[1]::uuid));

create policy dibujos_obj_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'dibujos' and public.es_miembro((storage.foldername(name))[1]::uuid));

create policy dibujos_obj_del on storage.objects for delete to authenticated
  using (bucket_id = 'dibujos' and public.es_miembro((storage.foldername(name))[1]::uuid));
