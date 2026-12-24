export async function resizeImage(file) {
  if (!file) throw new Error('Choose a photo first.');
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 25 * 1024 * 1024)
    throw new Error('Choose a PNG, JPEG or WebP under 25 MB.');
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

// A tiny square portrait (centre-cropped) for a member's avatar, kept well under
// the reducer's 24 KB inline cap so it rides along in the group state.
const SIDE = 128;
function squareDataUrl(source) {
  const w = source.width || source.naturalWidth, h = source.height || source.naturalHeight;
  const side = Math.min(w, h), sx = (w - side) / 2, sy = (h - side) / 2;
  const canvas = document.createElement('canvas');
  canvas.width = SIDE;
  canvas.height = SIDE;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#faf8f1';
  ctx.fillRect(0, 0, SIDE, SIDE);
  ctx.drawImage(source, sx, sy, side, side, 0, 0, SIDE, SIDE);
  let out;
  try {
    for (const q of [0.78, 0.6, 0.45, 0.3]) {
      out = canvas.toDataURL('image/jpeg', q);
      if (out.length < 23000) return out;
    }
  } catch {
    throw new Error("That image link doesn't allow copying — download it and upload the file instead.");
  }
  throw new Error('This photo is too detailed — try a simpler one.');
}

export async function resizeAvatar(file) {
  if (!file) throw new Error('Choose a photo first.');
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024)
    throw new Error('Choose a PNG, JPEG or WebP under 10 MB.');
  const bmp = await createImageBitmap(file);
  const out = squareDataUrl(bmp);
  bmp.close();
  return out;
}

export async function resizeAvatarFromUrl(url) {
  let u;
  try { u = new URL(url); } catch { throw new Error('That doesn’t look like a web link.'); }
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error('Use an http(s) image link.');
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.decoding = 'async';
  await new Promise((res, rej) => {
    img.onload = res;
    img.onerror = () => rej(new Error("Couldn’t load that link — download the image and upload the file instead."));
    img.src = u.href;
  });
  return squareDataUrl(img);
}
