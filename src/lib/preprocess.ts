export type PreprocessMode = "adaptive" | "binary" | "gray";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image"));
    img.src = src;
  });
}

/**
 * Adaptive (local-mean) threshold via an integral image. For each pixel we
 * compare it to the average of its neighbourhood minus a constant — this copes
 * with the uneven fading and watermark of thermal receipts far better than a
 * single global cutoff.
 */
function adaptiveThreshold(
  d: Uint8ClampedArray,
  lum: Float32Array,
  w: number,
  h: number,
): void {
  const iw = w + 1;
  const integral = new Float64Array(iw * (h + 1));
  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    const rowBase = y * w;
    const intRow = (y + 1) * iw;
    const intPrev = y * iw;
    for (let x = 0; x < w; x++) {
      rowSum += lum[rowBase + x];
      integral[intRow + x + 1] = integral[intPrev + x + 1] + rowSum;
    }
  }

  const radius = Math.max(8, Math.round(w / 60));
  const C = 10;
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(h, y + radius + 1);
    const rowBase = y * w;
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(w, x + radius + 1);
      const area = (x1 - x0) * (y1 - y0);
      const sum =
        integral[y1 * iw + x1] -
        integral[y0 * iw + x1] -
        integral[y1 * iw + x0] +
        integral[y0 * iw + x0];
      const mean = sum / area;
      const v = lum[rowBase + x] < mean - C ? 0 : 255;
      const idx = (rowBase + x) * 4;
      d[idx] = v;
      d[idx + 1] = v;
      d[idx + 2] = v;
      d[idx + 3] = 255;
    }
  }
}

/**
 * Prepare a ticket photo for OCR. Upscales small images, converts to grayscale,
 * then applies one of three enhancements so the OCR ensemble sees diverse views:
 * - "adaptive": local-mean threshold (best for faint/uneven print)
 * - "binary":   global contrast-stretch + threshold (drops the watermark)
 * - "gray":     contrast-stretched grayscale (gentle fallback)
 */
export async function preprocess(
  file: File,
  mode: PreprocessMode,
): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const baseW = img.naturalWidth || img.width;
    const baseH = img.naturalHeight || img.height;
    if (!baseW || !baseH) throw new Error("Empty image");

    const targetW = Math.min(2200, Math.max(1500, baseW));
    const scale = targetW / baseW;
    const w = Math.round(baseW * scale);
    const h = Math.round(baseH * scale);

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Canvas is not supported in this browser");
    ctx.drawImage(img, 0, 0, w, h);

    const image = ctx.getImageData(0, 0, w, h);
    const d = image.data;

    // Grayscale luminance, tracking min/max for the contrast stretch.
    const lum = new Float32Array(w * h);
    let min = 255;
    let max = 0;
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      lum[p] = l;
      if (l < min) min = l;
      if (l > max) max = l;
    }

    if (mode === "adaptive") {
      adaptiveThreshold(d, lum, w, h);
    } else {
      const range = Math.max(1, max - min);
      const THRESHOLD = 145;
      for (let i = 0, p = 0; i < d.length; i += 4, p++) {
        const stretched = ((lum[p] - min) / range) * 255;
        const v =
          mode === "binary" ? (stretched < THRESHOLD ? 0 : 255) : stretched;
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
        d[i + 3] = 255;
      }
    }

    ctx.putImageData(image, 0, 0);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}
