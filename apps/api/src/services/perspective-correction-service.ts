import sharp from "sharp";

export type PerspectivePoint = { x: number; y: number };

export class PerspectiveCorrectionError extends Error {
  constructor(message: string, readonly statusCode = 400) {
    super(message);
  }
}

export class PerspectiveCorrectionService {
  async correct(input: Buffer, normalizedCorners: PerspectivePoint[]) {
    validateCorners(normalizedCorners);
    const { data, info } = await sharp(input)
      .rotate()
      .resize(2000, 2000, { fit: "inside", withoutEnlargement: true })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const points = normalizedCorners.map((point) => ({ x: point.x * (info.width - 1), y: point.y * (info.height - 1) }));
    const [topLeft, topRight, bottomRight, bottomLeft] = points as [PerspectivePoint, PerspectivePoint, PerspectivePoint, PerspectivePoint];
    const measuredWidth = Math.max(distance(topLeft, topRight), distance(bottomLeft, bottomRight));
    const measuredHeight = Math.max(distance(topLeft, bottomLeft), distance(topRight, bottomRight));
    if (measuredWidth < 64 || measuredHeight < 64) throw new PerspectiveCorrectionError("Seçilen alan çok küçük. Ürünün dört dış köşesini işaretleyin.");

    const outputScale = Math.min(1, 1600 / Math.max(measuredWidth, measuredHeight));
    const width = Math.max(128, Math.round(measuredWidth * outputScale));
    const height = Math.max(128, Math.round(measuredHeight * outputScale));
    const mapping = squareToQuadrilateral(topLeft, topRight, bottomRight, bottomLeft);
    const output = Buffer.alloc(width * height * 4);

    for (let y = 0; y < height; y += 1) {
      const v = height === 1 ? 0 : y / (height - 1);
      for (let x = 0; x < width; x += 1) {
        const u = width === 1 ? 0 : x / (width - 1);
        const denominator = (mapping.g * u) + (mapping.h * v) + 1;
        const sourceX = ((mapping.a * u) + (mapping.b * v) + mapping.c) / denominator;
        const sourceY = ((mapping.d * u) + (mapping.e * v) + mapping.f) / denominator;
        sampleBilinear(data, info.width, info.height, sourceX, sourceY, output, (y * width + x) * 4);
      }
    }

    return {
      buffer: await sharp(output, { raw: { width, height, channels: 4 } }).png({ compressionLevel: 8 }).toBuffer(),
      width,
      height
    };
  }
}

function validateCorners(points: PerspectivePoint[]) {
  if (points.length !== 4 || points.some((point) => !Number.isFinite(point.x) || !Number.isFinite(point.y) || point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1)) {
    throw new PerspectiveCorrectionError("Dört geçerli köşe noktası gönderilmelidir.");
  }
  let area = 0;
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index]!;
    const next = points[(index + 1) % points.length]!;
    area += (current.x * next.y) - (next.x * current.y);
  }
  if (Math.abs(area) < 0.03) throw new PerspectiveCorrectionError("Köşeler geçerli bir ürün yüzeyi oluşturmuyor.");
  const crossProducts = points.map((point, index) => {
    const next = points[(index + 1) % 4]!;
    const following = points[(index + 2) % 4]!;
    return ((next.x - point.x) * (following.y - next.y)) - ((next.y - point.y) * (following.x - next.x));
  });
  if (crossProducts.some((cross) => cross === 0) || !(crossProducts.every((cross) => cross > 0) || crossProducts.every((cross) => cross < 0))) {
    throw new PerspectiveCorrectionError("Köşeleri sol üst, sağ üst, sağ alt ve sol alt sırasıyla seçin.");
  }
}

function squareToQuadrilateral(topLeft: PerspectivePoint, topRight: PerspectivePoint, bottomRight: PerspectivePoint, bottomLeft: PerspectivePoint) {
  const dx1 = topRight.x - bottomRight.x;
  const dx2 = bottomLeft.x - bottomRight.x;
  const dx3 = topLeft.x - topRight.x + bottomRight.x - bottomLeft.x;
  const dy1 = topRight.y - bottomRight.y;
  const dy2 = bottomLeft.y - bottomRight.y;
  const dy3 = topLeft.y - topRight.y + bottomRight.y - bottomLeft.y;
  const denominator = (dx1 * dy2) - (dx2 * dy1);
  const g = Math.abs(denominator) < 1e-8 ? 0 : ((dx3 * dy2) - (dx2 * dy3)) / denominator;
  const h = Math.abs(denominator) < 1e-8 ? 0 : ((dx1 * dy3) - (dx3 * dy1)) / denominator;
  return {
    a: topRight.x - topLeft.x + (g * topRight.x),
    b: bottomLeft.x - topLeft.x + (h * bottomLeft.x),
    c: topLeft.x,
    d: topRight.y - topLeft.y + (g * topRight.y),
    e: bottomLeft.y - topLeft.y + (h * bottomLeft.y),
    f: topLeft.y,
    g,
    h
  };
}

function sampleBilinear(source: Buffer, width: number, height: number, x: number, y: number, output: Buffer, outputIndex: number) {
  const clampedX = Math.max(0, Math.min(width - 1, x));
  const clampedY = Math.max(0, Math.min(height - 1, y));
  const x0 = Math.floor(clampedX);
  const y0 = Math.floor(clampedY);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const fx = clampedX - x0;
  const fy = clampedY - y0;
  for (let channel = 0; channel < 4; channel += 1) {
    const top = (source[((y0 * width + x0) * 4) + channel]! * (1 - fx)) + (source[((y0 * width + x1) * 4) + channel]! * fx);
    const bottom = (source[((y1 * width + x0) * 4) + channel]! * (1 - fx)) + (source[((y1 * width + x1) * 4) + channel]! * fx);
    output[outputIndex + channel] = Math.round((top * (1 - fy)) + (bottom * fy));
  }
}

function distance(first: PerspectivePoint, second: PerspectivePoint) {
  return Math.hypot(first.x - second.x, first.y - second.y);
}
