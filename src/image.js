export async function resizeImage(file) {
  if (!file) throw new Error('Choose a photo first.');
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024)
    throw new Error('Choose a PNG, JPEG or WebP under 5 MB.');
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1100 / Math.max(bmp.width, bmp.height)),
    canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#faf8f1';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  let out;
  for (const q of [0.82, 0.65, 0.45, 0.25]) {
    out = canvas.toDataURL('image/jpeg', q);
    if (out.length < 245000) return out;
  }
  throw new Error('This photo is too large. Try cropping it.');
}
