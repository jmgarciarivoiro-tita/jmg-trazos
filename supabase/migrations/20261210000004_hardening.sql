-- jmg-trazos · Ajustes sugeridos por el Security Advisor de Supabase
alter function public.edad_meses(date, date)   set search_path = public;
alter function public.touch_updated_at()       set search_path = public;
alter function public.dibujo_set_familia()     set search_path = public;

-- Las funciones SECURITY DEFINER no deben poder ejecutarse sin login (el grant por defecto es a PUBLIC)
revoke execute on function public.es_miembro(uuid)             from public, anon;
revoke execute on function public.crear_familia(text)          from public, anon;
revoke execute on function public.invitar_miembro(uuid, text)  from public, anon;
grant  execute on function public.es_miembro(uuid)             to authenticated, service_role;
grant  execute on function public.crear_familia(text)          to authenticated;
grant  execute on function public.invitar_miembro(uuid, text)  to authenticated;
