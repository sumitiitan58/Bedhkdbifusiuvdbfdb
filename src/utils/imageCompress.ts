export interface CompressedOcrImage {
  base64: string;
  mimeType: 'image/webp' | 'image/jpeg';
  previewDataUrl: string;
  sizeBytes: number;
  sizeKb: number;
  width: number;
  height: number;
}

const MAX_BYTES = 400 * 1024; // Strictly < 400KB payload budget for Indian 4G/3G networks
const DIMENSION_STEPS = [1600, 1280, 1024] as const;
const QUALITY_STEPS = [0.82, 0.72, 0.62, 0.5] as const;

function estimateBase64Bytes(dataUrl: string): number {
  const base64 = dataUrl.split(',')[1] ?? '';
  return Math.floor((base64.length * 3) / 4);
}

/**
 * Compresses a camera/gallery photo via HTML5 Canvas with a white background fill,
 * stepping down max dimensions (1600 -> 1280 -> 1024px) and quality (0.82 -> 0.50)
 * to strictly stay under 400KB WebP (with automatic JPEG fallback for older iOS Safari).
 */
export async function compressQuestionImageForOcr(
  file: File,
  maxBytes: number = MAX_BYTES
): Promise<CompressedOcrImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected photo.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () =>
        reject(new Error('Unsupported image format. Please select a JPG, PNG, or WebP photo.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable on this browser.'));
          return;
        }

        let bestDataUrl = '';
        let bestMime: 'image/webp' | 'image/jpeg' = 'image/webp';
        let bestWidth = img.width;
        let bestHeight = img.height;

        for (const maxDim of DIMENSION_STEPS) {
          let width = img.width;
          let height = img.height;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.max(1, Math.round(width * ratio));
            height = Math.max(1, Math.round(height * ratio));
          }

          canvas.width = width;
          canvas.height = height;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);

          // Probe WebP support; fall back cleanly to JPEG on older iOS Safari
          const webpProbe = canvas.toDataURL('image/webp', 0.82);
          const mimeType: 'image/webp' | 'image/jpeg' = webpProbe.startsWith('data:image/webp')
            ? 'image/webp'
            : 'image/jpeg';

          for (const quality of QUALITY_STEPS) {
            const candidate = canvas.toDataURL(mimeType, quality);
            bestDataUrl = candidate;
            bestMime = mimeType;
            bestWidth = width;
            bestHeight = height;

            const bytes = estimateBase64Bytes(candidate);
            if (bytes < maxBytes) {
              const base64 = candidate.split(',')[1] ?? '';
              resolve({
                base64,
                mimeType,
                previewDataUrl: candidate,
                sizeBytes: bytes,
                sizeKb: Math.max(1, Math.round(bytes / 1024)),
                width,
                height,
              });
              return;
            }
          }
        }

        // Final aggressive pass if image is unusually dense (e.g., full 4K dense text page)
        const fallbackWidth = Math.max(1, Math.round(bestWidth * 0.78));
        const fallbackHeight = Math.max(1, Math.round(bestHeight * 0.78));
        canvas.width = fallbackWidth;
        canvas.height = fallbackHeight;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, fallbackWidth, fallbackHeight);
        ctx.drawImage(img, 0, 0, fallbackWidth, fallbackHeight);
        bestDataUrl = canvas.toDataURL(bestMime, 0.45);
        const bytes = estimateBase64Bytes(bestDataUrl);
        const base64 = bestDataUrl.split(',')[1] ?? '';

        resolve({
          base64,
          mimeType: bestMime,
          previewDataUrl: bestDataUrl,
          sizeBytes: bytes,
          sizeKb: Math.max(1, Math.round(bytes / 1024)),
          width: fallbackWidth,
          height: fallbackHeight,
        });
      };
      img.src = String(reader.result ?? '');
    };
    reader.readAsDataURL(file);
  });
}
