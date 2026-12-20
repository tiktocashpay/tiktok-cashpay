export const MAX_KYC_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_PROOF_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_PROFILE_PHOTO_BYTES = 5 * 1024 * 1024;

interface CompressOptions {
  maxBytes?: number;
  maxDimension?: number;
  quality?: number;
  format?: 'jpeg' | 'webp';
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Não foi possível ler a imagem.'));
    };
    image.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number, type: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Não foi possível comprimir a imagem.'))),
      type,
      quality,
    );
  });
}

export async function compressImageFile(file: File, options: CompressOptions = {}): Promise<File> {
  const maxBytes = options.maxBytes ?? MAX_KYC_FILE_BYTES;
  const maxDimension = options.maxDimension ?? 1800;
  let quality = options.quality ?? 0.82;
  const mimeType = `image/${options.format ?? 'jpeg'}`;
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;

  const image = await loadImage(file);
  const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d');
  if (!context) return file;
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  let blob = await canvasToBlob(canvas, quality, mimeType);
  while (blob.size > maxBytes && quality > 0.35) {
    quality = Math.max(0.35, quality - 0.1);
    blob = await canvasToBlob(canvas, quality, mimeType);
  }
  let attempts = 0;
  while (blob.size > maxBytes && Math.max(canvas.width, canvas.height) > 320 && attempts < 6) {
    const nextScale = Math.max(0.55, Math.sqrt(maxBytes / blob.size) * 0.92);
    canvas.width = Math.max(1, Math.round(canvas.width * nextScale));
    canvas.height = Math.max(1, Math.round(canvas.height * nextScale));
    const resized = canvas.getContext('2d');
    if (!resized) return file;
    resized.fillStyle = '#ffffff';
    resized.fillRect(0, 0, canvas.width, canvas.height);
    resized.drawImage(image, 0, 0, canvas.width, canvas.height);
    blob = await canvasToBlob(canvas, 0.62, mimeType);
    attempts += 1;
  }
  if (blob.size > maxBytes) {
    throw new Error('A imagem continua acima do limite depois da compressão.');
  }

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'foto';
  const extension = blob.type === 'image/webp' ? 'webp' : 'jpg';
  return new File([blob], `${baseName}.${extension}`, { type: blob.type || mimeType, lastModified: Date.now() });
}

export function compressProofFile(file: File): Promise<File> {
  return compressImageFile(file, {
    maxBytes: MAX_PROOF_FILE_BYTES,
    maxDimension: 1600,
    quality: 0.6,
  });
}

export function compressProfilePhoto(file: File): Promise<File> {
  return compressImageFile(file, {
    maxBytes: MAX_PROFILE_PHOTO_BYTES,
    maxDimension: 720,
    quality: 0.58,
  });
}
