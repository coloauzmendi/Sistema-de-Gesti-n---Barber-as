// Fotos que sube el dueño (barberos y productos): se achican en el navegador y se pasan a
// WebP antes de subirlas. Así pesan poco, se ven rápido y no viaja la foto original
// (que puede traer la ubicación del celular en sus datos ocultos).

const MAX_INPUT = 15 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

export async function toWebp(file, max = 900) {
  if (!file || !TYPES.includes(file.type) || file.size > MAX_INPUT) {
    throw new Error("Elegí una foto JPG, PNG o WebP de menos de 15 MB.");
  }
  let bmp;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new Error("No se pudo leer esa foto. Probá con otra.");
  }
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d").drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const blob = await new Promise((r) => canvas.toBlob(r, "image/webp", 0.82));
  if (!blob) throw new Error("No se pudo preparar la foto.");
  return blob;
}

export const blobToDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = reject;
    fr.readAsDataURL(blob);
  });
