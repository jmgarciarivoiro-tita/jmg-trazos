# jmg-trazos

Seguimiento del desarrollo gráfico infantil a partir de dibujos. Es de uso familiar.

> **Qué hace y qué no hace.** Estima la **etapa de desarrollo gráfico** (Lowenfeld / Luquet) y cuenta los detalles de la figura humana (estilo Goodenough-Harris). También sugiere actividades de estímulo.
> **No interpreta emociones ni diagnostica.** Los indicadores proyectivos no tienen validez para eso, y un dibujo aislado no alcanza para sacar conclusiones. Lo que importa es la tendencia de varios meses, sumada a lo que el chico cuenta de su dibujo. Ante una duda sostenida, consultar con la maestra o la pediatra.

## Arquitectura

```
Celular (Next.js estático en GitHub Pages)
  ├─ ABM de niños ───────────────► Supabase Postgres (RLS por familia)
  ├─ Foto → JPEG 1600px ─────────► Supabase Storage (bucket privado "dibujos")
  └─ invoke analizar-dibujo ─────► Edge Function ──► Claude visión (salida estructurada)
                                          └────────► tabla analisis (run_id, prompt_version)
```

| CropNDVI | Trazos |
|---|---|
| lote | `ninos` |
| imagen Sentinel-2 | `dibujos` |
| estado fenológico | `rubrica_etapas` |
| predicción con run_id | `analisis` (historial completo) |

Privacidad: al modelo **no** se le manda el nombre del chico, solo la edad en meses, el contexto, la consigna y el relato. Las fotos quedan en un bucket privado y la app las muestra con URLs firmadas de 1 hora.

## Puesta en marcha

### Fase 0: repo
```powershell
.\bootstrap.ps1            # crea jmg-trazos privado, ramas production/staging/developer y protecciones
```

### Fase 1: Supabase (proyecto nuevo, separado de monitoreo-agro)
```powershell
npm i -g supabase
supabase login
supabase link --project-ref xtpmayemgnqsxgafrrfq   # jmg-trazos · sa-east-1
supabase db push   # ya aplicadas en el proyecto remoto (5 migraciones)
```
Configurá también estos dos puntos:
- **Auth → URL Configuration:** agregar `http://localhost:3000/login` y `https://<tu-app>.vercel.app/login` como Redirect URLs.
- **Auth → Providers → Email:** habilitado (magic link).

### Fase 3: Edge Function (Groq o Anthropic)
El proveedor se elige con `LLM_PROVIDER`. Si no lo definís, usa Groq cuando existe `GROQ_API_KEY`; si no, Anthropic.
```powershell
# Opción Groq
supabase secrets set GROQ_API_KEY=gsk_... --project-ref xtpmayemgnqsxgafrrfq
supabase secrets set GROQ_MODEL=qwen/qwen3.6-27b          # opcional; cualquier modelo de Groq con visión y tools
# Opción Anthropic
supabase secrets set ANTHROPIC_API_KEY=sk-ant-... --project-ref xtpmayemgnqsxgafrrfq
supabase secrets set ANTHROPIC_MODEL=claude-sonnet-5-5   # opcional
supabase functions deploy analizar-dibujo
```
Cada análisis guarda `proveedor:modelo` en `analisis.modelo`, así podés comparar los dos con los mismos dibujos (botón "Re-analizar").

### Fase 2: web
```powershell
cd web
npm install
npm run dev        # http://localhost:3000 (usa .env.local)
```

### Publicación en GitHub Pages
`bootstrap.ps1` deja todo configurado: repo público, Pages por Actions y las variables `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
Cada merge a `production` publica en `https://<usuario>.github.io/jmg-trazos/` (workflow `.github/workflows/deploy-pages.yml`).
La app es un export estático de Next.js (`output: "export"`). Las rutas usan query params (`/nino/?id=…`) para no necesitar servidor.

### Login con Google
1. **Google Cloud Console** → APIs y servicios → Pantalla de consentimiento (Externo, agregarte como usuario de prueba) → Credenciales → *ID de cliente OAuth* tipo **Aplicación web**.
   - Orígenes autorizados: `https://<usuario>.github.io` y `http://localhost:3000`
   - URI de redireccionamiento: `https://xtpmayemgnqsxgafrrfq.supabase.co/auth/v1/callback`
2. **Supabase** → Authentication → Providers → Google: pegar Client ID y Client Secret, habilitar.
3. **Supabase** → Authentication → URL Configuration → Redirect URLs:
   `http://localhost:3000/login/` y `https://<usuario>.github.io/jmg-trazos/login/`

### Cámara y audio
- La cámara (`getUserMedia`) y el micrófono (`MediaRecorder`) necesitan HTTPS. GitHub Pages lo tiene y localhost también cuenta como seguro.
- El audio se guarda en el bucket y la Edge Function lo transcribe con Groq Whisper (`GROQ_STT_MODEL`, por defecto `whisper-large-v3-turbo`) antes de analizar. Requiere `GROQ_API_KEY` aunque el análisis visual use Anthropic.

### Primer uso
1. Ingresar con tu email (magic link) y crear la familia.
2. Si Magali ya entró una vez con su email, sumarla desde "Sumar a otro adulto".
3. Dar de alta al primer niño o niña y subir un dibujo con su relato.


## Seguimiento integral (v4)

La ficha tiene cinco pestañas: **Producciones**, **Evolución**, **Hitos**, **Salud y bienestar** e **Informes**.

| Fuente | Qué aporta | Base |
|---|---|---|
| Producciones | Etapa gráfica, 8 dimensiones, Koppitz, manualidades | Lowenfeld, Luquet, Goodenough-Harris, Koppitz, Beery VMI, Ferreiro-Teberosky |
| Hitos | 44 conductas a los 3, 4 y 5 años en 4 dominios | CDC *Learn the Signs. Act Early.* (2022): el 75 % o más las logra a esa edad |
| Salud | Controles, visión, audición, crecimiento (percentiles del pediatra) | Contexto para leer las producciones |
| Bienestar | Sueño, juego, ánimo, novedades | Contexto, no diagnóstico |
| Evaluaciones externas | Informes del jardín, profesionales, cuestionarios oficiales | Resumen con palabras de la familia |

**Informes por período** (función `generar-informe`): semestre en curso o un rango a elección. Las señales salen de
`supabase/functions/generar-informe/reglas.ts`, con reglas fijas y versionadas (`r1.0`); el modelo de IA solo redacta el resumen, el plan y las preguntas para la pediatra.

| Regla | Dispara | Nivel |
|---|---|---|
| R1 | Pérdida de habilidades en los últimos 12 meses | Consultar |
| R2 | Hito de su edad marcado "Todavía no" | Consultar |
| R2b | Hito "A veces" más de 6 meses después de su edad | Acompañar |
| R3 | ≥3 producciones por debajo del rango en ≥2 meses (consultar si se repite en el período anterior) | Acompañar / Consultar |
| R4 | Mediana de etapa 2 escalones por debajo del período anterior | Consultar |
| R5 | Una dimensión en "inicial" en ≥3 producciones de ≥2 meses | Estimular |
| R6 | Sin figura humana en el protocolo desde los 5 años | Acompañar |
| R7 | Controles con tratamiento o derivación; sin control de visión o audición (3 a 7 años) | Informativo |
| R8 | ≥50 % de registros con ánimo difícil o mal sueño (mínimo 4) | Acompañar |
| R9 | Más de 90 días sin dibujo con protocolo | Informativo |

Collages, láminas y técnicas guiadas no cuentan para la etapa. Prematurez: edad corregida hasta los 24 meses.
Desde los 11 o 12 años el dibujo deja de reflejar maduración: las etapas `pseudonaturalista` y `expresion_adolescente` se registran como portfolio.

## Modelo de datos

- `familias`, `familia_miembros`: acceso compartido entre adultos.
- `ninos`: ABM con baja lógica (`activo = false`; los dibujos se conservan).
- `dibujos`: foto, fecha, contexto (casa/jardín), consigna, **relato** escrito o por audio (`audio_path`, transcripción automática). Estado: `pendiente → procesando → analizado | error`.
- `analisis`: etapa estimada vs. esperadas por edad, comparación, puntaje de figura, indicadores (jsonb) y sugerencias.
- `rubrica_etapas`: 7 etapas de 18 a 144 meses con rangos solapados. Es la fuente única que usa el prompt.
- `v_evolucion`: último análisis por dibujo, para graficar.

## Roadmap
- [x] Fase 0: repo y bootstrap
- [x] Fase 1: DDL, RLS, storage y rúbrica
- [x] Fase 2: ABM de niños y carga de dibujos desde el celular
- [x] Fase 3: analizador con visión (Groq o Claude)
- [x] Login con Google, cámara en la app y relato por audio con transcripción
- [ ] Fase 4: gráfico de evolución (etapa y puntaje de figura vs. edad) y biblioteca de estímulos
- [ ] Fase 5: alertas suaves (solo patrones sostenidos ≥ 3 meses; siempre derivan a un profesional)
- [ ] Extra: diario de conducta (sueño, juego, qué contó del día) para cruzar con los dibujos

## Convenciones
Las de MJT Dev Team: feature branches desde `production`, Conventional Commits `type (scope): #issue desc`, PR obligatorio y squash merge.
