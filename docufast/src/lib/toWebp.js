// Pictures shown to everyone (banners, logos) are saved as WebP: usually 30–60% smaller than
// JPG/PNG at the same look, so they load faster on phones. Keeps the original if WebP isn't
// smaller, the browser can't make WebP, or the file isn't a plain photo (GIF, SVG, PDF…).
export async function toWebp(file, { maxSide = 1920, quality = 0.85 } = {}) {
  if (!file || !/^image\/(jpeg|png)$/.test(file.type) || file.size < 30 * 1024) return file;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    c.getContext("2d").drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = await new Promise((res) => c.toBlob(res, "image/webp", quality));
    if (!blob || blob.type !== "image/webp" || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.(jpe?g|png)$/i, "") + ".webp", { type: "image/webp" });
  } catch {
    return file;
  }
}
