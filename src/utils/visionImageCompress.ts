export interface CompressedVisionImage {
  base64: string;
  mimeType: 'image/webp' | 'image/jpeg';
  previewDataUrl: string;
  sizeKb: number;
}

const MAX_VISION_BASE64_CHARS = 500_000; // ~375 KB binary (safely under 400KB API limit)

/**
 * Compresses any uploaded or camera-captured photo (handwritten numerical,
 * textbook page, diagram, or NCERT figure) onto a white-filled HTML5 Canvas
 * to < 380KB WebP (with automatic JPEG fallback for iOS Safari).
 */
export async function compressImageForVision(file: File): Promise<CompressedVisionImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please upload a valid image file (PNG, JPG, WebP, or HEIC).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode this image format. Try JPG or PNG.'));
    el.src = rawDataUrl;
  });

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas image compression is unavailable in this browser.');
  }

  const probeWebp = canvas.toDataURL('image/webp');
  const preferredMime: 'image/webp' | 'image/jpeg' = probeWebp.startsWith('data:image/webp')
    ? 'image/webp'
    : 'image/jpeg';

  const maxDims = [1400, 1100, 880, 680];
  const qualities = [0.82, 0.68, 0.54, 0.42];

  let bestDataUrl = '';

  for (const maxDim of maxDims) {
    let width = img.naturalWidth || maxDim;
    let height = img.naturalHeight || maxDim;
    if (width > maxDim || height > maxDim) {
      const scale = Math.min(maxDim / width, maxDim / height);
      width = Math.max(1, Math.round(width * scale));
      height = Math.max(1, Math.round(height * scale));
    }

    canvas.width = width;
    canvas.height = height;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    for (const q of qualities) {
      const candidate = canvas.toDataURL(preferredMime, q);
      const base64Part = candidate.split(',')[1] ?? '';
      bestDataUrl = candidate;
      if (base64Part.length <= MAX_VISION_BASE64_CHARS) {
        return {
          base64: base64Part,
          mimeType: preferredMime,
          previewDataUrl: candidate,
          sizeKb: Math.max(1, Math.round((base64Part.length * 3) / 4 / 1024)),
        };
      }
    }
  }

  const fallbackBase64 = bestDataUrl.split(',')[1] ?? '';
  return {
    base64: fallbackBase64,
    mimeType: preferredMime,
    previewDataUrl: bestDataUrl,
    sizeKb: Math.max(1, Math.round((fallbackBase64.length * 3) / 4 / 1024)),
  };
}
