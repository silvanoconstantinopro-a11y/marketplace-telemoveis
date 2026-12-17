/* Reduz fotografias grandes antes de as enviar (telemóveis geram 4–8 MB):
   máx. 1600 px no lado maior, JPEG 85 %. PNG/WEBP pequenos seguem como estão. */
const MAX = 1600;
export async function optimizarImagem(file) {
  try {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || typeof createImageBitmap !== 'function') return file;
    const bmp = await createImageBitmap(file);
    const escala = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
    if (escala === 1 && file.size < 600 * 1024) { bmp.close?.(); return file; }
    const w = Math.round(bmp.width * escala), h = Math.round(bmp.height * escala);
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);         // PNG com transparência → fundo branco
    ctx.drawImage(bmp, 0, 0, w, h); bmp.close?.();
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch { return file; }
}
