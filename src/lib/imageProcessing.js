import { supabase } from './supabase';

const TARGET_SIZE = 400;
const WEBP_QUALITY = 0.8;
const BUCKET = 'student-photos';

// Center-crop the image to a square and resize to TARGET_SIZE × TARGET_SIZE,
// then encode as WebP. Output is typically 25-40 KB regardless of source size.
export async function processStudentPhoto(file) {
  if (!file) throw new Error('No file provided');
  if (!file.type.startsWith('image/')) throw new Error('File is not an image');
  if (file.size > 15 * 1024 * 1024) throw new Error('Image is larger than 15 MB');

  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - side) / 2;
  const sy = (bitmap.height - side) / 2;

  const canvas = document.createElement('canvas');
  canvas.width = TARGET_SIZE;
  canvas.height = TARGET_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, TARGET_SIZE, TARGET_SIZE);
  bitmap.close?.();

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      b => b ? resolve(b) : reject(new Error('Canvas encoding failed')),
      'image/webp',
      WEBP_QUALITY
    );
  });
  return blob;
}

export async function uploadStudentPhoto({ schoolId, studentId, blob }) {
  // A new name each time. Browsers keep a picture for an hour, so under the old name they
  // went on showing the photo from before.
  const path = `${schoolId}/${studentId}-${Date.now().toString(36)}.webp`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, blob, {
      contentType: 'image/webp',
      upsert: true,
      cacheControl: '3600',
    });
  if (error) throw error;
  return path;
}

export async function deleteStudentPhoto(path) {
  if (!path) return;
  await supabase.storage.from(BUCKET).remove([path]);
}

export function getStudentPhotoUrl(path, cacheKey) {
  if (!path) return null;
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  const url = data?.publicUrl;
  if (!url) return null;
  return cacheKey ? `${url}?v=${cacheKey}` : url;
}

const LOGO_SIZE = 300;

// The logo of a school, small enough to be kept as text in school_information.
export async function smallLogo(file) {
  if (!file.type.startsWith('image/')) throw new Error('File is not an image');
  const address = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = address;
    await image.decode();
    const scale = Math.min(1, LOGO_SIZE / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', WEBP_QUALITY);
  } finally {
    URL.revokeObjectURL(address);
  }
}
