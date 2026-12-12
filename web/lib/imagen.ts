// Convierte cualquier foto del celular a JPEG de hasta 1600 px por lado (debajo del límite de 5 MB de la API).
// Contempla los casos que fallan en Android:
//  - HEIC/HEIF (formato "alta eficiencia" de Samsung y iPhone): Chrome no lo decodifica → se convierte con heic2any.
//  - Fotos de muchos megapíxeles: decodificarlas enteras agota la memoria → se decodifican ya achicadas.
//  - Navegadores sin createImageBitmap completo → se intenta con un <img>.

const MAX_SUBIDA = 5 * 1024 * 1024;
const TIPOS_OK = ["image/jpeg", "image/png", "image/webp"];

function esHeic(b: Blob) {
  const nombre = (b as File).name?.toLowerCase() ?? "";
  return /heic|heif/.test(b.type) || nombre.endsWith(".heic") || nombre.endsWith(".heif");
}

async function aHeicJpeg(b: Blob): Promise<Blob> {
  const { default: heic2any } = await import("heic2any");
  const r = await heic2any({ blob: b, toType: "image/jpeg", quality: 0.9 });
  return Array.isArray(r) ? r[0] : r;
}

type Fuente = { src: CanvasImageSource; w: number; h: number; cerrar?: () => void };

async function decodificar(b: Blob, maxLado: number): Promise<Fuente> {
  // 1) Directo
  try {
    const bm = await createImageBitmap(b);
    return { src: bm, w: bm.width, h: bm.height, cerrar: () => bm.close() };
  } catch { /* sigue */ }
  // 2) Ya achicada (evita quedarse sin memoria con fotos enormes)
  try {
    const bm = await createImageBitmap(b, { resizeWidth: maxLado * 2, resizeQuality: "high" });
    return { src: bm, w: bm.width, h: bm.height, cerrar: () => bm.close() };
  } catch { /* sigue */ }
  // 3) Con un <img>
  const url = URL.createObjectURL(b);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return { src: img, w: img.naturalWidth, h: img.naturalHeight, cerrar: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw new Error("decode");
  }
}

export async function prepararImagen(file: Blob, maxLado = 1600, calidad = 0.85): Promise<Blob> {
  let b = file;
  if (esHeic(b)) {
    try { b = await aHeicJpeg(b); }
    catch { throw new Error("No se pudo convertir la foto HEIC. Probá sacarla con la cámara de la app o cambiar la cámara del celular a formato JPEG."); }
  }

  let fuente: Fuente;
  try {
    fuente = await decodificar(b, maxLado);
  } catch {
    // Último recurso: si ya es un formato aceptado y no es muy pesada, se sube tal cual.
    if (TIPOS_OK.includes(b.type) && b.size <= MAX_SUBIDA) return b;
    // Quizás era HEIC sin extensión ni tipo: probamos convertir.
    try {
      const conv = await aHeicJpeg(b);
      fuente = await decodificar(conv, maxLado);
    } catch {
      throw new Error("El celular no pudo leer esta foto. Probá sacarla con la cámara de la app, o elegirla desde Galería (no desde Google Fotos en la nube).");
    }
  }

  const escala = Math.min(1, maxLado / Math.max(fuente.w, fuente.h));
  const w = Math.round(fuente.w * escala), h = Math.round(fuente.h * escala);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // fondo blanco por si viene PNG transparente
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(fuente.src, 0, 0, w, h);
  fuente.cerrar?.();
  return await new Promise((ok, fail) =>
    canvas.toBlob((r) => (r ? ok(r) : fail(new Error("No se pudo procesar la imagen"))), "image/jpeg", calidad));
}
