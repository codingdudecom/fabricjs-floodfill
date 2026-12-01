import assert from 'node:assert/strict';
import { test } from 'node:test';
import { floodFillPixels } from '../src/index.js';

const red = [235, 72, 86, 255];
const colors = {
  '.': [255, 255, 255, 255],
  '#': [0, 0, 0, 255],
  '+': [175, 175, 175, 255],
  't': [120, 80, 60, 0],
  'z': [0, 0, 0, 0],
  'a': [0, 0, 0, 85]
};
const strict = { tolerance: 0, edgeTolerance: 0 };

function bitmap(rows) {
  return {
    width: rows[0].length,
    height: rows.length,
    data: Uint8ClampedArray.from(rows.flatMap(row => [...row].flatMap(symbol => colors[symbol])))
  };
}

function pixel(patch, x, y) {
  if (x < patch.x || y < patch.y || x >= patch.x + patch.width || y >= patch.y + patch.height) {
    return [0, 0, 0, 0];
  }
  const offset = ((y - patch.y) * patch.width + x - patch.x) * 4;
  return Array.from(patch.data.subarray(offset, offset + 4));
}

test('crops a connected fill and leaves the source and adjacent regions unchanged', () => {
  const source = bitmap(['.......', '.#####.', '.#.#.#.', '.#.#.#.', '.#####.', '.......']);
  const original = source.data.slice();
  const patch = floodFillPixels(source, 2, 2, red, strict);
  assert.deepEqual([patch.x, patch.y, patch.width, patch.height, patch.pixelCount], [2, 2, 1, 2, 2]);
  assert.deepEqual(pixel(patch, 2, 3), red);
  assert.equal(pixel(patch, 4, 2)[3], 0);
  assert.deepEqual(source.data, original);
});

test('keeps diagonal neighbors separate, even with gap closing', () => {
  const source = bitmap(['.#', '#.']);
  for (const gapClose of [0, 2, 16]) {
    const patch = floodFillPixels(source, 0, 0, red, { ...strict, gapClose });
    assert.equal(patch.pixelCount, 1);
    assert.equal(pixel(patch, 1, 1)[3], 0);
  }
});

test('handles opened and closed gaps with the same source and keeps interior corners', () => {
  const source = bitmap([
    '..............',
    '..............',
    '..##########..',
    '..#........#..',
    '..#........#..',
    '...........#..',
    '..#........#..',
    '..#........#..',
    '..##########..',
    '..............'
  ]);
  const open = floodFillPixels(source, 5, 5, red, strict);
  const closed = floodFillPixels(source, 5, 5, red, { ...strict, gapClose: 2 });
  assert.deepEqual(pixel(open, 0, 0), red);
  assert.equal(pixel(closed, 0, 0)[3], 0);
  assert.deepEqual(pixel(closed, 3, 3), red);
  assert.deepEqual(pixel(floodFillPixels(source, 3, 3, red, { ...strict, gapClose: 2 }), 3, 3), red);
});

test('color tolerance is relative to the original seed and softens only adjacent edges', () => {
  const source = bitmap(['..++#', '..++#']);
  const patch = floodFillPixels(source, 0, 0, red);
  assert.deepEqual(pixel(patch, 1, 0), red);
  assert.equal(patch.edgePixelCount, 2);
  assert.equal(pixel(patch, 2, 0)[3], 255);
  assert.equal(pixel(patch, 3, 0)[3], 0);
  assert.equal(floodFillPixels(source, 0, 0, red, { tolerance: 80 }).pixelCount, 8);
});

test('ignores RGB hidden by alpha and can paint a soft edge against transparent line art', () => {
  const source = bitmap(['.za#t']);
  // A native canvas normally clears hidden RGB, but raw ImageData can retain it.
  source.data.set([225, 230, 99, 0], 0);
  const patch = floodFillPixels(source, 0, 0, red);
  assert.equal(patch.pixelCount, 2);
  assert.deepEqual(pixel(patch, 1, 0), red);
  assert.equal(pixel(patch, 2, 0)[3], 0);
  assert.equal(pixel(patch, 4, 0)[3], 0);

  const unprotected = floodFillPixels(source, 0, 0, red, { ignoreBlack: false });
  assert.ok(pixel(unprotected, 2, 0)[3] > 0 && pixel(unprotected, 2, 0)[3] < 255);
});

test('protects black seeds and blocks fills through black even at maximum tolerance', () => {
  const source = bitmap(['.#.']);
  const options = { tolerance: 255, gapClose: 4 };
  assert.equal(floodFillPixels(source, 1, 0, red, options), null);
  const patch = floodFillPixels(source, 0, 0, red, options);
  assert.equal(patch.pixelCount, 1);
  assert.equal(pixel(patch, 1, 0)[3], 0);
  assert.equal(pixel(patch, 2, 0)[3], 0);
  assert.deepEqual(pixel(floodFillPixels(source, 1, 0, red, {
    ...strict, ignoreBlack: false
  }), 1, 0), red);
});

test('returns null for out-of-bounds, transparent, or same-color fills', () => {
  const source = bitmap(['.']);
  assert.equal(floodFillPixels(source, -1, 0, red), null);
  assert.equal(floodFillPixels(source, 0, Number.NaN, red), null);
  assert.equal(floodFillPixels(source, 0, 0, [10, 20, 70, 0]), null);
  assert.equal(floodFillPixels(source, 0, 0, colors['.']), null);
  assert.throws(() => floodFillPixels(source, 0, 0, red, { gapClose: 17 }), RangeError);
});

test('scanline connectivity matches a reference search over irregular regions', () => {
  let random = 17;
  for (let sample = 0; sample < 60; sample += 1) {
    const width = 15;
    const height = 11;
    const rows = Array.from({ length: height }, () => Array.from({ length: width }, () => {
      random = (random * 1664525 + 1013904223) >>> 0;
      return random % 10 < 7 ? '.' : '#';
    }).join(''));
    const x = sample % width;
    const y = sample % height;
    const seed = rows[y][x];
    const queue = [[x, y]];
    const seen = new Set([y * width + x]);

    for (let cursor = 0; cursor < queue.length; cursor += 1) {
      const [column, row] = queue[cursor];
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const nx = column + dx;
        const ny = row + dy;
        const index = ny * width + nx;
        if (rows[ny]?.[nx] !== seed || seen.has(index)) continue;
        seen.add(index);
        queue.push([nx, ny]);
      }
    }

    const patch = floodFillPixels(bitmap(rows), x, y, red, { ...strict, ignoreBlack: false });
    assert.equal(patch.pixelCount, seen.size);
    for (let row = 0; row < height; row += 1) {
      for (let column = 0; column < width; column += 1) {
        assert.equal(pixel(patch, column, row)[3], seen.has(row * width + column) ? 255 : 0);
      }
    }
  }
});
