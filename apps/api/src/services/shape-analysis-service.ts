import sharp from "sharp";

export type ShapeReport = {
  isPlanar: boolean;
  solidity: number;
  rectangularity: number;
  foregroundRatio: number;
};

type Point = { x: number; y: number };

const SAMPLE_SIZE = 200;
const ALPHA_THRESHOLD = 40;
const MIN_FOREGROUND_POINTS = 40;
const SOLIDITY_THRESHOLD = 0.88;
const RECTANGULARITY_THRESHOLD = 0.8;

/**
 * Estimates whether a background-removed product cutout is a flat, rectangular
 * surface (box, book, card, screen) rather than a fully 3D object. Flat surfaces
 * can be angle-corrected for free with PerspectiveCorrectionService instead of
 * paying for a full AI re-photograph.
 */
export class ShapeAnalysisService {
  async analyze(input: Buffer): Promise<ShapeReport> {
    const { data, info } = await sharp(input)
      .resize(SAMPLE_SIZE, SAMPLE_SIZE, { fit: "inside", withoutEnlargement: false })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const { width, height, channels } = info;
    const points: Point[] = [];
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const alpha = data[(((y * width) + x) * channels) + (channels - 1)]!;
        if (alpha > ALPHA_THRESHOLD) points.push({ x, y });
      }
    }

    if (points.length < MIN_FOREGROUND_POINTS) {
      return { isPlanar: false, solidity: 0, rectangularity: 0, foregroundRatio: 0 };
    }

    const hull = convexHull(points);
    const hullArea = Math.max(1, polygonArea(hull));
    const foregroundArea = points.length;
    const rectArea = Math.max(1, minAreaRect(hull));

    const solidity = Math.min(1, foregroundArea / hullArea);
    const rectangularity = Math.min(1, hullArea / rectArea);
    const foregroundRatio = foregroundArea / (width * height);
    const isPlanar = solidity >= SOLIDITY_THRESHOLD && rectangularity >= RECTANGULARITY_THRESHOLD;

    return {
      isPlanar,
      solidity: round(solidity),
      rectangularity: round(rectangularity),
      foregroundRatio: round(foregroundRatio)
    };
  }
}

function round(value: number) {
  return Math.round(value * 1000) / 1000;
}

function convexHull(points: Point[]): Point[] {
  const sorted = [...points].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const cross = (o: Point, a: Point, b: Point) => ((a.x - o.x) * (b.y - o.y)) - ((a.y - o.y) * (b.x - o.x));

  const lower: Point[] = [];
  for (const point of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, point) <= 0) lower.pop();
    lower.push(point);
  }
  const upper: Point[] = [];
  for (let index = sorted.length - 1; index >= 0; index -= 1) {
    const point = sorted[index]!;
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, point) <= 0) upper.pop();
    upper.push(point);
  }
  lower.pop();
  upper.pop();
  return [...lower, ...upper];
}

function polygonArea(polygon: Point[]) {
  if (polygon.length < 3) return 0;
  let area = 0;
  for (let index = 0; index < polygon.length; index += 1) {
    const current = polygon[index]!;
    const next = polygon[(index + 1) % polygon.length]!;
    area += (current.x * next.y) - (next.x * current.y);
  }
  return Math.abs(area) / 2;
}

/** Rotating calipers: minimum-area bounding rectangle over a convex hull. */
function minAreaRect(hull: Point[]) {
  if (hull.length < 3) return Number.POSITIVE_INFINITY;
  let minArea = Number.POSITIVE_INFINITY;
  for (let index = 0; index < hull.length; index += 1) {
    const p1 = hull[index]!;
    const p2 = hull[(index + 1) % hull.length]!;
    const edgeX = p2.x - p1.x;
    const edgeY = p2.y - p1.y;
    const edgeLength = Math.hypot(edgeX, edgeY);
    if (edgeLength === 0) continue;
    const axisX = edgeX / edgeLength;
    const axisY = edgeY / edgeLength;
    const perpX = -axisY;
    const perpY = axisX;

    let minU = Number.POSITIVE_INFINITY;
    let maxU = Number.NEGATIVE_INFINITY;
    let minV = Number.POSITIVE_INFINITY;
    let maxV = Number.NEGATIVE_INFINITY;
    for (const point of hull) {
      const u = (point.x * axisX) + (point.y * axisY);
      const v = (point.x * perpX) + (point.y * perpY);
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    const area = (maxU - minU) * (maxV - minV);
    if (area < minArea) minArea = area;
  }
  return minArea;
}
