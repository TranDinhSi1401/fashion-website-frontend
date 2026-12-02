import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { buildProductSizeGuide, sortSizes } from '../src/utils/sizeGuide.ts';

describe('sortSizes', () => {
  test('sắp xếp đúng thứ tự size chữ từ XS đến 4XL/5XL và không làm biến đổi mảng gốc', () => {
    const raw = ['4XL', '2XL', '3XL', 'L', 'XL', 'M', 'S'];
    const sorted = sortSizes(raw);
    assert.deepEqual(sorted, ['S', 'M', 'L', 'XL', '2XL', '3XL', '4XL']);
    assert.deepEqual(raw, ['4XL', '2XL', '3XL', 'L', 'XL', 'M', 'S']);
  });

  test('sắp xếp đúng thứ tự size số tăng dần cho quần', () => {
    assert.deepEqual(sortSizes(['36', '29', '32', '30', '35', '31', '34', '33']), [
      '29',
      '30',
      '31',
      '32',
      '33',
      '34',
      '35',
      '36',
    ]);
  });

  test('hỗ trợ alias XXL/XXXL và Freesize đứng sau các size chuẩn', () => {
    assert.deepEqual(sortSizes(['Freesize', 'XXXL', 'M', 'XS', 'XXL']), [
      'XS',
      'M',
      'XXL',
      'XXXL',
      'Freesize',
    ]);
  });
});

describe('buildProductSizeGuide', () => {
  test('tự động dùng bảng Quần (vòng eo, vòng mông) và đồng bộ 29..36 cho sản phẩm quần size số', () => {
    const guide = buildProductSizeGuide(
      ['36', '29', '31', '30', '33', '32', '35', '34'],
      'Quần nam - QST2001'
    );
    assert.ok(guide);
    assert.equal(guide.category, 'bottom');
    assert.deepEqual(
      guide.columns.map((c) => c.label),
      ['Chiều cao', 'Cân nặng', 'Vòng eo', 'Vòng mông']
    );
    assert.deepEqual(
      guide.rows.map((r) => r.size),
      ['29', '30', '31', '32', '33', '34', '35', '36']
    );
    assert.equal(guide.rows[0].waist, '75 – 78 cm');
  });

  test('tự động đồng bộ đủ các size áo S..4XL thay vì dừng ở XL', () => {
    const guide = buildProductSizeGuide(
      ['4XL', '2XL', '3XL', 'L', 'XL', 'M', 'S'],
      'Áo Polo Nam Pique'
    );
    assert.ok(guide);
    assert.equal(guide.category, 'top');
    assert.deepEqual(
      guide.columns.map((c) => c.label),
      ['Chiều cao', 'Cân nặng', 'Vòng ngực']
    );
    assert.deepEqual(
      guide.rows.map((r) => r.size),
      ['S', 'M', 'L', 'XL', '2XL', '3XL', '4XL']
    );
    assert.equal(guide.rows[6].chest, '120 – 126 cm');
  });

  test('nhận diện quần dùng size chữ dựa trên tên sản phẩm', () => {
    const guide = buildProductSizeGuide(['M', 'L', 'XL'], 'Quần Short Thể Thao Nam');
    assert.ok(guide);
    assert.equal(guide.category, 'bottom');
    assert.equal(guide.rows[0].waist, '78 – 82 cm');
  });

  test('xử lý an toàn Freesize, size lạ và danh sách rỗng', () => {
    assert.equal(buildProductSizeGuide([], 'Áo thun'), null);

    const freesize = buildProductSizeGuide(['Freesize'], 'Áo khoác');
    assert.ok(freesize);
    assert.equal(freesize.category, 'freesize');
    assert.equal(freesize.rows.length, 1);

    const custom = buildProductSizeGuide(['S', 'CUSTOM'], 'Áo sơ mi');
    assert.ok(custom);
    assert.deepEqual(
      custom.rows.map((r) => r.size),
      ['S', 'CUSTOM']
    );
    assert.equal(custom.rows[1].chest, 'Đang cập nhật');
  });
});
