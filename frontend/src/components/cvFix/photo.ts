/**
 * Turning a photo the person picked into what the CV stores: a 480 px square
 * JPEG data URL. Cropped from the middle (a little above it on a portrait,
 * where the face usually is), drawn on white so a transparent PNG does not turn
 * black, and re-encoded, which also drops EXIF data such as GPS.
 */

export const PHOTO_SIZE = 480;
const MAX_INPUT_BYTES = 20 * 1024 * 1024;

export function squareCrop(width: number, height: number): { sx: number; sy: number; side: number } {
  const side = Math.min(width, height);
  return {
    sx: Math.round((width - side) / 2),
    sy: height > width ? Math.round((height - side) / 4) : 0,
    side,
  };
}

async function decode(file: File): Promise<CanvasImageSource & { width: number; height: number }> {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(file, { imageOrientation: 'from-image' });
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Throws Error('unreadable') for anything that is not a picture the browser can open. */
export async function toSquareJpeg(file: File): Promise<string> {
  if (!file.type.startsWith('image/') || file.size > MAX_INPUT_BYTES) throw new Error('unreadable');
  try {
    const source = await decode(file);
    const { sx, sy, side } = squareCrop(source.width, source.height);
    const canvas = document.createElement('canvas');
    canvas.width = PHOTO_SIZE;
    canvas.height = PHOTO_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx || !side) throw new Error('unreadable');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE);
    ctx.drawImage(source, sx, sy, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
    const url = canvas.toDataURL('image/jpeg', 0.85);
    if (!url.startsWith('data:image/jpeg')) throw new Error('unreadable');
    return url;
  } catch {
    throw new Error('unreadable');
  }
}
