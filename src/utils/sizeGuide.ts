import type { ProductSizeRange } from '../types/product';
import { normalizeSize } from './catalog.ts';

// ============================================================================
// 1. BẢNG SIZE RIÊNG THEO TỪNG SẢN PHẨM (TỪ BACKEND / ADMIN)
// ============================================================================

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

// ============================================================================
// 2. SẮP XẾP KÍCH CỠ & BẢNG QUY ĐỔI THAM KHẢO ĐỒNG BỘ THEO BIẾN THỂ
// ============================================================================

export type SizeGuideCategory = 'top' | 'bottom' | 'freesize';

export type SizeGuideMetricKey = 'height' | 'weight' | 'chest' | 'waist' | 'hip' | 'note';

export interface SizeGuideColumn {
  key: SizeGuideMetricKey;
  label: string;
}

export interface SizeGuideRow {
  size: string;
  height?: string;
  weight?: string;
  chest?: string;
  waist?: string;
  hip?: string;
  note?: string;
}

export interface ProductSizeGuide {
  category: SizeGuideCategory;
  subtitle: string;
  hint: string;
  columns: SizeGuideColumn[];
  rows: SizeGuideRow[];
}

const LETTER_SIZE_WEIGHT: Record<string, number> = {
  XXS: 0,
  XS: 1,
  S: 2,
  M: 3,
  L: 4,
  XL: 5,
  '2XL': 6,
  XXL: 6,
  '3XL': 7,
  XXXL: 7,
  '4XL': 8,
  XXXXL: 8,
  '5XL': 9,
  XXXXXL: 9,
};

const FREESIZE_ALIASES = new Set(['FREESIZE', 'FREE SIZE', 'FS', 'ONESIZE', 'ONE SIZE']);

const CANONICAL_SIZE_ALIAS: Record<string, string> = {
  XXL: '2XL',
  XXXL: '3XL',
  XXXXL: '4XL',
  XXXXXL: '5XL',
};

function stripAccents(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

function canonicalLookupKey(size: string): string {
  const upper = size.trim().toUpperCase();
  if (FREESIZE_ALIASES.has(upper)) {
    return 'FREESIZE';
  }
  return CANONICAL_SIZE_ALIAS[upper] ?? upper;
}

function sizeSortRank(size: string): [number, number, string] {
  const upper = size.trim().toUpperCase();
  if (upper in LETTER_SIZE_WEIGHT) {
    return [0, LETTER_SIZE_WEIGHT[upper], upper];
  }
  if (/^\d+(\.\d+)?$/.test(upper)) {
    return [1, Number(upper), upper];
  }
  if (FREESIZE_ALIASES.has(upper)) {
    return [2, 0, upper];
  }
  return [3, 0, upper];
}

/**
 * Sắp xếp danh sách kích cỡ theo chuẩn thời trang:
 * Size chữ (XXS → XS → S → M → L → XL → 2XL → 3XL → 4XL → 5XL) → Size số tăng dần (28 → 36) → Freesize → Khác.
 */
export function sortSizes(sizes: string[]): string[] {
  return [...sizes]
    .map((item) => item.trim())
    .filter(Boolean)
    .sort((a, b) => {
      const [groupA, numA, textA] = sizeSortRank(a);
      const [groupB, numB, textB] = sizeSortRank(b);
      if (groupA !== groupB) return groupA - groupB;
      if (numA !== numB) return numA - numB;
      return textA.localeCompare(textB, 'vi');
    });
}

const TOP_COLUMNS: SizeGuideColumn[] = [
  { key: 'height', label: 'Chiều cao' },
  { key: 'weight', label: 'Cân nặng' },
  { key: 'chest', label: 'Vòng ngực' },
];

const BOTTOM_COLUMNS: SizeGuideColumn[] = [
  { key: 'height', label: 'Chiều cao' },
  { key: 'weight', label: 'Cân nặng' },
  { key: 'waist', label: 'Vòng eo' },
  { key: 'hip', label: 'Vòng mông' },
];

const FREESIZE_COLUMNS: SizeGuideColumn[] = [
  { key: 'height', label: 'Chiều cao phù hợp' },
  { key: 'weight', label: 'Cân nặng phù hợp' },
  { key: 'note', label: 'Độ vừa vặn' },
];

const TOP_MEASUREMENTS: Record<string, Omit<SizeGuideRow, 'size'>> = {
  XXS: { height: '1m50 – 1m57', weight: '40 – 46 kg', chest: '80 – 84 cm' },
  XS: { height: '1m56 – 1m63', weight: '47 – 53 kg', chest: '84 – 88 cm' },
  S: { height: '1m62 – 1m68', weight: '54 – 61 kg', chest: '88 – 92 cm' },
  M: { height: '1m68 – 1m74', weight: '62 – 68 kg', chest: '92 – 96 cm' },
  L: { height: '1m74 – 1m79', weight: '69 – 76 kg', chest: '96 – 102 cm' },
  XL: { height: '1m79 – 1m85', weight: '77 – 84 kg', chest: '102 – 108 cm' },
  '2XL': { height: '1m82 – 1m88', weight: '85 – 92 kg', chest: '108 – 114 cm' },
  '3XL': { height: '1m84 – 1m90', weight: '93 – 100 kg', chest: '114 – 120 cm' },
  '4XL': { height: '1m85 – 1m92', weight: '101 – 110 kg', chest: '120 – 126 cm' },
  '5XL': { height: '1m86 – 1m95', weight: '111 – 120 kg', chest: '126 – 132 cm' },
  FREESIZE: { height: '1m55 – 1m78', weight: '45 – 75 kg', chest: 'Form rộng linh hoạt' },
};

const BOTTOM_MEASUREMENTS: Record<string, Omit<SizeGuideRow, 'size'>> = {
  // Size số quần
  '26': { height: '1m55 – 1m62', weight: '44 – 49 kg', waist: '66 – 69 cm', hip: '84 – 87 cm' },
  '27': { height: '1m58 – 1m64', weight: '48 – 53 kg', waist: '69 – 72 cm', hip: '87 – 90 cm' },
  '28': { height: '1m60 – 1m67', weight: '52 – 57 kg', waist: '72 – 75 cm', hip: '90 – 93 cm' },
  '29': { height: '1m63 – 1m70', weight: '56 – 61 kg', waist: '75 – 78 cm', hip: '93 – 96 cm' },
  '30': { height: '1m66 – 1m73', weight: '60 – 65 kg', waist: '78 – 81 cm', hip: '96 – 99 cm' },
  '31': { height: '1m69 – 1m76', weight: '64 – 69 kg', waist: '81 – 84 cm', hip: '99 – 102 cm' },
  '32': { height: '1m72 – 1m78', weight: '68 – 74 kg', waist: '84 – 87 cm', hip: '102 – 105 cm' },
  '33': { height: '1m74 – 1m80', weight: '73 – 79 kg', waist: '87 – 90 cm', hip: '105 – 108 cm' },
  '34': { height: '1m76 – 1m83', weight: '78 – 85 kg', waist: '90 – 94 cm', hip: '108 – 112 cm' },
  '35': { height: '1m78 – 1m85', weight: '84 – 91 kg', waist: '94 – 98 cm', hip: '112 – 116 cm' },
  '36': { height: '1m80 – 1m88', weight: '90 – 98 kg', waist: '98 – 102 cm', hip: '116 – 120 cm' },
  '37': { height: '1m82 – 1m90', weight: '97 – 105 kg', waist: '102 – 106 cm', hip: '120 – 124 cm' },
  '38': { height: '1m84 – 1m92', weight: '104 – 112 kg', waist: '106 – 110 cm', hip: '124 – 128 cm' },
  // Size chữ quần (short, jogger, quần thun)
  XXS: { height: '1m50 – 1m57', weight: '40 – 46 kg', waist: '64 – 68 cm', hip: '82 – 86 cm' },
  XS: { height: '1m56 – 1m63', weight: '47 – 53 kg', waist: '68 – 72 cm', hip: '86 – 90 cm' },
  S: { height: '1m62 – 1m68', weight: '54 – 61 kg', waist: '73 – 77 cm', hip: '90 – 94 cm' },
  M: { height: '1m68 – 1m74', weight: '62 – 68 kg', waist: '78 – 82 cm', hip: '94 – 98 cm' },
  L: { height: '1m74 – 1m79', weight: '69 – 76 kg', waist: '83 – 87 cm', hip: '98 – 103 cm' },
  XL: { height: '1m79 – 1m85', weight: '77 – 84 kg', waist: '88 – 92 cm', hip: '103 – 108 cm' },
  '2XL': { height: '1m82 – 1m88', weight: '85 – 92 kg', waist: '93 – 98 cm', hip: '108 – 113 cm' },
  '3XL': { height: '1m84 – 1m90', weight: '93 – 100 kg', waist: '99 – 104 cm', hip: '113 – 118 cm' },
  '4XL': { height: '1m85 – 1m92', weight: '101 – 110 kg', waist: '105 – 112 cm', hip: '118 – 124 cm' },
  '5XL': { height: '1m86 – 1m95', weight: '111 – 120 kg', waist: '112 – 118 cm', hip: '124 – 130 cm' },
  FREESIZE: { height: '1m55 – 1m78', weight: '45 – 75 kg', waist: 'Co giãn linh hoạt', hip: 'Form rộng thoải mái' },
};

const BOTTOM_NAME_REGEX = /\b(quan|jean|jeans|kaki|khaki|short|shorts|jogger|chino|trousers|pants)\b/;

/**
 * Tạo dữ liệu Bảng quy đổi kích cỡ tham khảo đồng bộ hoàn toàn với các size sản phẩm đang bán
 * (dùng khi sản phẩm chưa có bảng size riêng từ Backend).
 */
export function buildProductSizeGuide(
  productSizes: string[],
  productName = ''
): ProductSizeGuide | null {
  const uniqueOrdered = sortSizes([...new Set(productSizes.map((s) => s.trim()).filter(Boolean))]);
  if (!uniqueOrdered.length) return null;

  const onlyFreesize = uniqueOrdered.every((size) => FREESIZE_ALIASES.has(size.toUpperCase()));
  if (onlyFreesize) {
    return {
      category: 'freesize',
      subtitle: 'Thông số tham khảo cho thiết kế Freesize',
      hint: 'Thiết kế Freesize có phom dáng thoải mái, phù hợp với nhiều vóc dáng trong khoảng số đo bên dưới.',
      columns: FREESIZE_COLUMNS,
      rows: uniqueOrdered.map((size) => ({
        size,
        height: '1m55 – 1m78',
        weight: '45 – 75 kg',
        note: 'Form thoải mái / co giãn linh hoạt',
      })),
    };
  }

  const hasNumericSize = uniqueOrdered.some((size) => /^\d+(\.\d+)?$/.test(size));
  const isBottomProduct = hasNumericSize || BOTTOM_NAME_REGEX.test(stripAccents(productName));

  if (isBottomProduct) {
    return {
      category: 'bottom',
      subtitle: 'Bảng thông số tham khảo cho Quần (đồng bộ theo các size hiện có của sản phẩm)',
      hint: 'Gợi ý: Nếu thích mặc ôm gọn ở phần hông và đùi, hãy chọn đúng theo vòng eo; nếu thích thoải mái hoặc bụng dưới tròn, hãy tăng 1 size.',
      columns: BOTTOM_COLUMNS,
      rows: uniqueOrdered.map((size) => {
        const key = canonicalLookupKey(size);
        const measurements = BOTTOM_MEASUREMENTS[key];
        return measurements
          ? { size, ...measurements }
          : { size, height: 'Theo form chuẩn', weight: 'Theo form chuẩn', waist: 'Đang cập nhật', hip: 'Đang cập nhật' };
      }),
    };
  }

  return {
    category: 'top',
    subtitle: 'Bảng thông số tham khảo cho Áo (đồng bộ theo các size hiện có của sản phẩm)',
    hint: 'Gợi ý: Nếu bạn thích mặc ôm vừa vặn, hãy chọn đúng theo cân nặng và vòng ngực; nếu thích thoải mái, hãy tăng 1 size.',
    columns: TOP_COLUMNS,
    rows: uniqueOrdered.map((size) => {
      const key = canonicalLookupKey(size);
      const measurements = TOP_MEASUREMENTS[key];
      return measurements
        ? { size, ...measurements }
        : { size, height: 'Theo form chuẩn', weight: 'Theo form chuẩn', chest: 'Đang cập nhật' };
    }),
  };
}
