/**
 * Client-side product image validation and WebP compression (<= 1200px, max 5 MB).
 */

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_IMAGE_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMAGE_DIMENSION = 1200;
export const WEBP_QUALITY = 0.8;

/**
 * Validate an image File before compression or upload.
 * @param {File | null | undefined} file
 * @returns {{ valid: boolean, error: string | null }}
 */
export function validateImageFile(file) {
  if (!file) {
    return { valid: false, error: 'Please select an image file.' };
  }

  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type)) {
    return {
      valid: false,
      error: 'Unsupported file type. Please upload a JPEG, PNG, or WebP image.',
    };
  }

  if (typeof file.size === 'number' && file.size > MAX_IMAGE_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: 'File is too large. Maximum allowed size is 5 MB.',
    };
  }

  return { valid: true, error: null };
}

/**
 * Resize and compress a validated image File to WebP (<= 1200px max dimension).
 * @param {File} file
 * @param {{ maxDimension?: number, quality?: number }} [options]
 * @returns {Promise<Blob>}
 */
export function compressImageToWebP(
  file,
  { maxDimension = MAX_IMAGE_DIMENSION, quality = WEBP_QUALITY } = {}
) {
  const validation = validateImageFile(file);
  if (!validation.valid) {
    return Promise.reject(new Error(validation.error));
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        if (!width || !height) {
          reject(new Error('Image has invalid dimensions.'));
          return;
        }

        if (width > height) {
          if (width > maxDimension) {
            height = Math.max(1, Math.round(height * (maxDimension / width)));
            width = maxDimension;
          }
        } else if (height > maxDimension) {
          width = Math.max(1, Math.round(width * (maxDimension / height)));
          height = maxDimension;
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Unable to initialize canvas for image compression.'));
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('WebP image compression failed.'));
              return;
            }
            if (blob.size > MAX_IMAGE_FILE_SIZE_BYTES) {
              reject(new Error('Compressed image still exceeds 5 MB limit.'));
              return;
            }
            resolve(blob);
          },
          'image/webp',
          quality
        );
      };

      img.onerror = () => reject(new Error('Failed to load image for processing.'));
      img.src = event.target?.result;
    };

    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}
