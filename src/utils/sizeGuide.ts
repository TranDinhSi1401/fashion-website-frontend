import type { ProductSizeRange } from '../types/product';
import { normalizeSize } from './catalog.ts';

export const emptySizeProfile = { height: '', weight: '' };
export type SizeProfile = typeof emptySizeProfile;

export function positiveNumber(value: string) {
  const number = Number(value.trim().replace(',', '.'));
  return Number.isFinite(number) && number > 0 ? number : undefined;
}

export function matchingSizes(guide: ProductSizeRange[] | null | undefined, profile: SizeProfile): string[] {
  const height = positiveNumber(profile.height);
  const weight = positiveNumber(profile.weight);
  if ((!height && !weight) || (profile.height && !height) || (profile.weight && !weight)) return [];

  return [...new Set((guide || []).filter(row => (
    (!height || (row.minHeightCm != null && row.maxHeightCm != null && height >= row.minHeightCm && height <= row.maxHeightCm))
    && (!weight || (row.minWeightKg != null && row.maxWeightKg != null && weight >= row.minWeightKg && weight <= row.maxWeightKg))
  )).map(row => normalizeSize(row.size)))];
}

export function formatSizeGuide(guide: ProductSizeRange[] = []) {
  return guide.map(row => [
    row.size,
    row.minHeightCm == null ? '' : `${row.minHeightCm}-${row.maxHeightCm}`,
    row.minWeightKg == null ? '' : `${row.minWeightKg}-${row.maxWeightKg}`,
  ].join(' | ')).join('\n');
}

export function parseSizeGuide(text: string, sizes: string[]): ProductSizeRange[] {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (lines.length > 30) throw new Error('Bảng size có tối đa 30 dòng.');
  const usedSizes = new Set<string>();
  const variantSizes = new Set(sizes.map(normalizeSize));
  return lines.map((line, index) => {
    const [rawSize, height, weight, ...extra] = line.split('|').map(field => field.trim());
    const size = normalizeSize(rawSize);
    const badLine = () => new Error(`Bảng size, dòng ${index + 1}. Dùng định dạng M | 168-174 | 62-68.`);
    if (height === undefined || weight === undefined || extra.length || (!height && !weight)) throw badLine();
    if (!variantSizes.has(size)) throw new Error(`Size ${size || '(trống)'} ở dòng ${index + 1} cần có trong danh sách biến thể.`);
    if (usedSizes.has(size)) throw new Error(`Size ${size} xuất hiện nhiều lần trong bảng size.`);
    usedSizes.add(size);

    const parseRange = (field: string) => {
      if (!field) return [undefined, undefined];
      const parts = field.split(/\s*[-–]\s*/);
      const [min, max] = parts.map(positiveNumber);
      if (parts.length !== 2 || min === undefined || max === undefined || min > max) throw badLine();
      return [min, max];
    };
    const [minHeightCm, maxHeightCm] = parseRange(height);
    const [minWeightKg, maxWeightKg] = parseRange(weight);
    return { size, minHeightCm, maxHeightCm, minWeightKg, maxWeightKg };
  });
}
