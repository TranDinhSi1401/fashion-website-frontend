import test from 'node:test';
import assert from 'node:assert/strict';
import { emptySizeProfile, formatSizeGuide, matchingSizes, parseSizeGuide } from '../src/utils/sizeGuide.ts';

test('individual guides can suggest different sizes for the same measurements', () => {
  const profile = { height: '172', weight: '65,5' };
  const firstGuide = parseSizeGuide('M | 168-174 | 62-68', ['M']);
  const secondGuide = parseSizeGuide('L | 170-175 | 65-70', ['L']);

  assert.deepEqual(matchingSizes(firstGuide, profile), ['M']);
  assert.deepEqual(matchingSizes(secondGuide, profile), ['L']);
  assert.deepEqual(matchingSizes(firstGuide, { ...profile, weight: '' }), ['M']);
  assert.deepEqual(matchingSizes(firstGuide, { ...profile, height: '', weight: '90' }), []);
  assert.deepEqual(matchingSizes(firstGuide, emptySizeProfile), []);
});

test('the admin guide can be cleared and rejects missing, duplicate or reversed ranges', () => {
  const guide = parseSizeGuide('xxl | | 80-90', ['2XL']);
  assert.equal(formatSizeGuide(guide), '2XL |  | 80-90');
  assert.deepEqual(parseSizeGuide('', ['M']), []);
  assert.throws(() => parseSizeGuide('M | 170-160 |', ['M']));
  assert.throws(() => parseSizeGuide('M | |', ['M']));
  assert.throws(() => parseSizeGuide('M | 160-170 |\nM | 160-170 |', ['M']));
  assert.throws(() => parseSizeGuide('M | 160-170 |', ['L']));
});
