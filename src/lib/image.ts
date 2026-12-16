export const MAX_FILE_BYTES = 15 * 1024 * 1024;
export const MAX_IMAGE_EDGE = 1280;
export const MAX_DECODE_PIXELS = 60_000_000;
const SUPPORTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export interface PreparedImage { canvas: HTMLCanvasElement; preview: string; filename: string; originalWidth: number; originalHeight: number }

export function validateImage(file: Pick<File, 'type' | 'size'>): void {
  if (!SUPPORTED_TYPES.includes(file.type)) throw new Error('JPG, PNG, WEBP 파일을 골라 주세요. HEIC는 JPG로 변환해 주세요.');
  if (file.size > MAX_FILE_BYTES) throw new Error('사진은 최대 15MB까지 사용할 수 있어요. 크기를 줄인 뒤 다시 올려 주세요.');
  if (file.size === 0) throw new Error('비어 있는 파일이에요. 다른 사진을 골라 주세요.');
}

export function resizeDimensions(width: number, height: number, maxEdge = MAX_IMAGE_EDGE): { width: number; height: number } {
  if (![width, height, maxEdge].every((n) => Number.isFinite(n) && n > 0)) throw new Error('올바르지 않은 이미지 크기예요.');
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export async function prepareImage(file: File): Promise<PreparedImage> {
  validateImage(file);
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    try { await image.decode(); } catch { throw new Error('사진을 열지 못했어요. 손상되지 않은 JPG, PNG, WEBP 파일로 다시 시도해 주세요.'); }
    if (image.naturalWidth * image.naturalHeight > MAX_DECODE_PIXELS) throw new Error('사진 해상도가 너무 커요. 6,000만 화소 이하로 줄여 주세요.');
    const dimensions = resizeDimensions(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = dimensions.width;
    canvas.height = dimensions.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('이 브라우저에서 사진을 처리할 수 없어요. 최신 브라우저로 다시 시도해 주세요.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    // Local, downscaled preview; original file is never retained or uploaded.
    return { canvas, preview: canvas.toDataURL('image/jpeg', 0.85), filename: file.name, originalWidth: image.naturalWidth, originalHeight: image.naturalHeight };
  } finally { URL.revokeObjectURL(url); }
}
