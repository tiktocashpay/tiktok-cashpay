export const MAX_KYC_FILE_BYTES = 5 * 1024 * 1024;

interface CompressOptions {
  maxBytes?: number;
  maxDimension?: number;
  quality?: number;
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

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Não foi possível comprimir a imagem.'))),
      'image/jpeg',
      quality,
    );
  });
}

export async function compressImageFile(file: File, options: CompressOptions = {}): Promise<File> {
  const maxBytes = options.maxBytes ?? MAX_KYC_FILE_BYTES;
  const maxDimension = options.maxDimension ?? 1800;
  let quality = options.quality ?? 0.82;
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

  let blob = await canvasToBlob(canvas, quality);
  while (blob.size > maxBytes && quality > 0.35) {
    quality = Math.max(0.35, quality - 0.1);
    blob = await canvasToBlob(canvas, quality);
  }
  if (blob.size > maxBytes) {
    const nextScale = Math.max(0.2, Math.sqrt(maxBytes / blob.size) * 0.95);
    canvas.width = Math.max(1, Math.round(canvas.width * nextScale));
    canvas.height = Math.max(1, Math.round(canvas.height * nextScale));
    const resized = canvas.getContext('2d');
    if (!resized) return file;
    resized.fillStyle = '#ffffff';
    resized.fillRect(0, 0, canvas.width, canvas.height);
    resized.drawImage(image, 0, 0, canvas.width, canvas.height);
    blob = await canvasToBlob(canvas, 0.7);
  }
  if (blob.size > maxBytes) {
    throw new Error('A imagem continua acima de 5 MB depois da compressão.');
  }

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'foto';
  return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
}
