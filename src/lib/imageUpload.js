import { supabase } from './supabase';

const BUCKET_NAME = 'contestant-photos';
const MAX_INPUT_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB bucket limit
const MAX_DIMENSION = 1000;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const PUBLIC_URL_MARKER = `/storage/v1/object/public/${BUCKET_NAME}/`;

function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function decodeImageWithOrientation(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fall back to HTMLImageElement if createImageBitmap options are unsupported
    }
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read the selected image file.'));
    };

    img.src = objectUrl;
  });
}

export function validateImageFile(file) {
  if (!file) {
    return 'Please choose an image file.';
  }
  if (!ALLOWED_MIME_TYPES.has(file.type) || file.size > MAX_INPUT_BYTES) {
    return 'Please choose a JPG, PNG or WebP image under 15 MB.';
  }
  return null;
}

export async function compressImage(file) {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const decoded = await decodeImageWithOrientation(file);

  try {
    const longestSide = Math.max(decoded.width, decoded.height);
    const scale = longestSide > MAX_DIMENSION ? MAX_DIMENSION / longestSide : 1;
    const targetWidth = Math.max(1, Math.round(decoded.width * scale));
    const targetHeight = Math.max(1, Math.round(decoded.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image processing is not supported in this browser.');
    }

    ctx.drawImage(decoded.source, 0, 0, targetWidth, targetHeight);

    // Check WebP support; fall back to JPEG if browser returns PNG/null for image/webp
    let targetMime = 'image/webp';
    let extension = 'webp';
    let blob = await canvasToBlob(canvas, targetMime, 0.82);

    if (!blob || blob.type !== 'image/webp') {
      targetMime = 'image/jpeg';
      extension = 'jpg';
      blob = await canvasToBlob(canvas, targetMime, 0.82);
    }

    if (!blob) {
      throw new Error('Could not process the selected image.');
    }

    // Aim for under ~300 KB; if still above 500 KB, step down quality to ~0.6
    if (blob.size > 300 * 1024) {
      const mediumBlob = await canvasToBlob(canvas, targetMime, 0.72);
      if (mediumBlob && mediumBlob.type === targetMime && mediumBlob.size < blob.size) {
        blob = mediumBlob;
      }
    }

    if (blob.size > 500 * 1024) {
      const lowBlob = await canvasToBlob(canvas, targetMime, 0.6);
      if (lowBlob && lowBlob.type === targetMime && lowBlob.size < blob.size) {
        blob = lowBlob;
      }
    }

    if (blob.size >= MAX_UPLOAD_BYTES) {
      throw new Error('Compressed image is still larger than 2 MB. Please choose a smaller photo.');
    }

    return {
      blob,
      mimeType: targetMime,
      extension,
    };
  } finally {
    decoded.cleanup();
  }
}

export async function uploadContestantPhoto(file) {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  const { blob, mimeType, extension } = await compressImage(file);
  const uniqueId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const filePath = `${uniqueId}.${extension}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(filePath, blob, {
      contentType: mimeType,
      cacheControl: '31536000',
      upsert: false,
    });

  if (uploadError) {
    if (uploadError.statusCode === '403' || uploadError.message?.toLowerCase().includes('policy')) {
      throw new Error('You do not have permission to upload photos. Please sign in again.');
    }
    throw new Error('Could not upload the photo. Please try again.');
  }

  const { data } = supabase.storage.from(BUCKET_NAME).getPublicUrl(filePath);
  return data.publicUrl;
}

export function extractStoragePathFromUrl(url) {
  if (!url || typeof url !== 'string') return null;

  try {
    const parsed = new URL(url);
    const configuredUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
    if (configuredUrl) {
      const expectedHost = new URL(configuredUrl).hostname;
      if (parsed.hostname !== expectedHost) {
        return null;
      }
    }

    const markerIndex = parsed.pathname.indexOf(PUBLIC_URL_MARKER);
    if (markerIndex === -1) return null;

    const rawPath = parsed.pathname.slice(markerIndex + PUBLIC_URL_MARKER.length);
    const decodedPath = decodeURIComponent(rawPath).replace(/^\/+/, '');
    return decodedPath || null;
  } catch {
    return null;
  }
}

export async function removePhotoByUrl(url) {
  if (!supabase) return false;

  const objectPath = extractStoragePathFromUrl(url);
  if (!objectPath) return false;

  try {
    const { error } = await supabase.storage.from(BUCKET_NAME).remove([objectPath]);
    if (error) {
      console.warn('Contestant photo cleanup warning: could not remove old file.');
      return false;
    }
    return true;
  } catch {
    console.warn('Contestant photo cleanup warning: storage request failed.');
    return false;
  }
}
