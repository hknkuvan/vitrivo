import sharp from "sharp";

/**
 * Q04: "gerçek açı değişimi için birbirinden farklı aynı ürüne ait 2–3 referans zorunlu."
 * Aynı fotoğrafın veya yakın kopyaların ikinci kez yüklenmesi çoklu referans sayılmaz.
 * Algısal aHash + Hamming mesafesi ile yakın-kopyalar elenir.
 */
export async function averageHash(buffer: Buffer): Promise<bigint> {
  const { data } = await sharp(buffer)
    .rotate()
    .greyscale()
    .resize(8, 8, { fit: "fill" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  let sum = 0;
  for (const value of data) sum += value;
  const mean = sum / data.length;
  let hash = 0n;
  for (let index = 0; index < 64; index += 1) {
    if (data[index]! >= mean) hash |= 1n << BigInt(index);
  }
  return hash;
}

export function hammingDistance(a: bigint, b: bigint): number {
  let x = a ^ b;
  let count = 0;
  while (x > 0n) {
    count += Number(x & 1n);
    x >>= 1n;
  }
  return count;
}

/** Yakın-kopyaları eleyip benzersiz referans buffer'larını (giriş sırasında) döndürür. */
export async function dedupeReferences(buffers: Buffer[], threshold = 6): Promise<Buffer[]> {
  const hashes = await Promise.all(buffers.map(averageHash));
  const kept: Buffer[] = [];
  const keptHashes: bigint[] = [];
  buffers.forEach((buffer, index) => {
    if (keptHashes.some((seen) => hammingDistance(seen, hashes[index]!) <= threshold)) return;
    kept.push(buffer);
    keptHashes.push(hashes[index]!);
  });
  return kept;
}

/** Benzersiz (birbirinden yeterince farklı) referans sayısı. */
export async function distinctReferenceCount(buffers: Buffer[], threshold = 6): Promise<number> {
  return (await dedupeReferences(buffers, threshold)).length;
}
