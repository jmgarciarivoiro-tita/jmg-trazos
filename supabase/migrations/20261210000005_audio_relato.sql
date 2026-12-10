-- jmg-trazos · Relato por audio con transcripción automática
alter table public.dibujos
  add column if not exists audio_path    text,
  add column if not exists relato_origen text check (relato_origen in ('texto','audio'));

-- El bucket acepta también los formatos de audio de Chrome/Android (webm/ogg) e iPhone (mp4/m4a)
update storage.buckets
set allowed_mime_types = array[
  'image/jpeg','image/png','image/webp',
  'audio/webm','audio/ogg','audio/mp4','audio/x-m4a','audio/mpeg','audio/wav'
]
where id = 'dibujos';
