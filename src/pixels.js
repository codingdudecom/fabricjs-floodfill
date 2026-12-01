const OPEN = 1;
const WALL = 2;
const FILLED = 3;
const DIRECTIONS = [
  [-1, 0], [1, 0], [0, -1], [0, 1],
  [-1, -1], [1, -1], [-1, 1], [1, 1]
];

/**
 * Return a cropped RGBA overlay for the four-connected region at (x, y).
 * The source stays intact. This function needs no Fabric or browser globals.
 */
export function floodFillPixels(source, x, y, color, options = {}) {
  const { data, width, height } = source;
  if (!Number.isInteger(width) || !Number.isInteger(height) ||
      width < 1 || height < 1 || data.length !== width * height * 4) {
    throw new RangeError('The source must contain width × height RGBA pixels.');
  }
  if (color.length !== 4 || !Array.from(color).every(channel =>
    Number.isInteger(channel) && channel >= 0 && channel <= 255)) {
    throw new RangeError('The fill color must contain four RGBA bytes.');
  }

  const tolerance = boundedOption(options.tolerance, 24, 255, 'tolerance');
  const edgeTolerance = boundedOption(options.edgeTolerance, 128, 255, 'edgeTolerance');
  const gapClose = boundedOption(options.gapClose, 0, 16, 'gapClose');
  const ignoreBlack = options.ignoreBlack ?? true;
  x = Math.floor(x);
  y = Math.floor(y);
  if (!Number.isFinite(x) || !Number.isFinite(y) ||
      x < 0 || y < 0 || x >= width || y >= height || color[3] === 0) {
    return null;
  }

  const seed = y * width + x;
  const seedOffset = seed * 4;
  if (ignoreBlack && isVisibleBlack(data, seedOffset)) return null;

  const red = data[seedOffset];
  const green = data[seedOffset + 1];
  const blue = data[seedOffset + 2];
  const alpha = data[seedOffset + 3];
  if (alpha === 255 && color[3] === 255 &&
      red === color[0] && green === color[1] && blue === color[2]) {
    return null;
  }

  const state = new Uint8Array(width * height);
  const spans = [];
  const radius = Math.ceil(gapClose / 2);
  let clearance;
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  let pixelCount = 0;

  function difference(offset) {
    const otherAlpha = data[offset + 3];
    if (alpha === 255 && otherAlpha === 255) {
      return Math.max(
        Math.abs(red - data[offset]),
        Math.abs(green - data[offset + 1]),
        Math.abs(blue - data[offset + 2])
      );
    }
    // Compare premultiplied colors so hidden RGB in transparent pixels is ignored.
    return Math.max(
      Math.abs(alpha - otherAlpha),
      Math.abs(red * alpha - data[offset] * otherAlpha) / 255,
      Math.abs(green * alpha - data[offset + 1] * otherAlpha) / 255,
      Math.abs(blue * alpha - data[offset + 2] * otherAlpha) / 255
    );
  }

  function classify(index) {
    if (state[index] === 0) {
      const offset = index * 4;
      const protectedBlack = ignoreBlack && isVisibleBlack(data, offset);
      state[index] = !protectedBlack && difference(offset) <= tolerance ? OPEN : WALL;
    }
    return state[index];
  }

  if (radius > 0) {
    for (let index = 0; index < state.length; index += 1) classify(index);
    clearance = distanceFromWalls(state, width, height, radius);
  }

  function available(index) {
    return classify(index) === OPEN && (!clearance || clearance[index] > radius);
  }

  function addSpan(row, column) {
    const start = row * width;
    let first = column;
    let last = column;

    while (first > 0 && available(start + first - 1)) first -= 1;
    while (last + 1 < width && available(start + last + 1)) last += 1;
    state.fill(FILLED, start + first, start + last + 1);
    spans.push(start + first, last);
    left = Math.min(left, first);
    top = Math.min(top, row);
    right = Math.max(right, last);
    bottom = Math.max(bottom, row);
    pixelCount += last - first + 1;
    return last;
  }

  let start = seed;
  if (!available(seed)) {
    start = findNearbyCore(state, clearance, width, height, seed, radius);
    // A local detail can be thinner than the gap setting at every point.
    if (start === -1) {
      clearance = null;
      start = seed;
    }
  }
  addSpan(Math.floor(start / width), start % width);
  while (spans.length > 0) {
    const last = spans.pop();
    const firstIndex = spans.pop();
    const first = firstIndex % width;
    const row = (firstIndex - first) / width;
    for (let adjacent = row - 1; adjacent <= row + 1; adjacent += 2) {
      if (adjacent < 0 || adjacent >= height) continue;
      const base = adjacent * width;
      for (let column = first; column <= last; column += 1) {
        if (available(base + column)) column = addSpan(adjacent, column);
      }
    }
  }

  // Restore the narrow rim around the connected core without flooding through
  // the closed gap. Each round grows only from the previous round's pixels.
  if (clearance) {
    for (let round = 1; round <= radius; round += 1) {
      const from = FILLED + round - 1;
      const minX = Math.max(0, left - 1);
      const maxX = Math.min(width - 1, right + 1);
      const minY = Math.max(0, top - 1);
      const maxY = Math.min(height - 1, bottom + 1);
      for (let row = minY; row <= maxY; row += 1) {
        for (let column = minX; column <= maxX; column += 1) {
          const index = row * width + column;
          if (state[index] !== OPEN ||
              !hasRimNeighbor(state, width, height, column, row, from)) continue;
          state[index] = from + 1;
          left = Math.min(left, column);
          top = Math.min(top, row);
          right = Math.max(right, column);
          bottom = Math.max(bottom, row);
          pixelCount += 1;
        }
      }
    }
  }

  if (edgeTolerance > 0) {
    left = Math.max(0, left - 1);
    top = Math.max(0, top - 1);
    right = Math.min(width - 1, right + 1);
    bottom = Math.min(height - 1, bottom + 1);
  }

  const patchWidth = right - left + 1;
  const patchHeight = bottom - top + 1;
  const patch = new Uint8ClampedArray(patchWidth * patchHeight * 4);
  let edgePixelCount = 0;
  for (let row = top; row <= bottom; row += 1) {
    for (let column = left; column <= right; column += 1) {
      const index = row * width + column;
      const output = ((row - top) * patchWidth + column - left) * 4;
      if (state[index] >= FILLED) {
        patch[output] = color[0];
        patch[output + 1] = color[1];
        patch[output + 2] = color[2];
        patch[output + 3] = color[3];
      } else if (edgeTolerance > 0 && classify(index) === WALL &&
          hasNeighbor(state, width, height, column, row, FILLED, 255)) {
        const offset = index * 4;
        if (ignoreBlack && isVisibleBlack(data, offset)) continue;
        const limit = Math.min(255, tolerance + edgeTolerance);
        const delta = difference(offset);
        if (delta >= limit) continue;
        const coverage = 1 - (delta - tolerance) / (limit - tolerance);
        if (alpha === 0) {
          // Simulate laying the paint underneath partially transparent line art.
          const ink = data[offset + 3] / 255;
          for (let channel = 0; channel < 3; channel += 1) {
            patch[output + channel] = data[offset + channel] * ink + color[channel] * (1 - ink);
          }
          patch[output + 3] = color[3] * coverage;
        } else if (alpha === 255 && data[offset + 3] === 255) {
          // Recolor the inferred background contribution while retaining edge shading.
          patch[output] = data[offset] + (color[0] - red) * coverage;
          patch[output + 1] = data[offset + 1] + (color[1] - green) * coverage;
          patch[output + 2] = data[offset + 2] + (color[2] - blue) * coverage;
          patch[output + 3] = color[3];
        } else {
          patch[output] = color[0];
          patch[output + 1] = color[1];
          patch[output + 2] = color[2];
          patch[output + 3] = color[3] * coverage;
        }
        if (patch[output + 3] > 0) edgePixelCount += 1;
      }
    }
  }

  return { x: left, y: top, width: patchWidth, height: patchHeight, data: patch, pixelCount, edgePixelCount };
}

function isVisibleBlack(data, offset) {
  return data[offset] === 0 && data[offset + 1] === 0 &&
    data[offset + 2] === 0 && data[offset + 3] > 0;
}

function boundedOption(value, fallback, max, name) {
  if (value === undefined) return fallback;
  if (!Number.isInteger(value) || value < 0 || value > max) {
    throw new RangeError(name + ' must be an integer from 0 to ' + max + '.');
  }
  return value;
}

function hasNeighbor(state, width, height, x, y, minimum, maximum) {
  const index = y * width + x;
  return (x > 0 && state[index - 1] >= minimum && state[index - 1] <= maximum) ||
    (x + 1 < width && state[index + 1] >= minimum && state[index + 1] <= maximum) ||
    (y > 0 && state[index - width] >= minimum && state[index - width] <= maximum) ||
    (y + 1 < height && state[index + width] >= minimum && state[index + width] <= maximum);
}

function hasRimNeighbor(state, width, height, x, y, value) {
  for (const [dx, dy] of DIRECTIONS) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
    if (state[ny * width + nx] === value &&
        canStep(state, width, x, y, dx, dy)) return true;
  }
  return false;
}

function canStep(state, width, x, y, dx, dy) {
  // Preserve four-connected topology even when restoring a diagonal rim.
  return dx === 0 || dy === 0 ||
    (state[y * width + x + dx] !== WALL || state[(y + dy) * width + x] !== WALL);
}

function distanceFromWalls(state, width, height, radius) {
  const distance = new Uint8Array(state.length);
  distance.fill(radius + 1);

  // Two passes compute a square-pixel distance to the nearest wall.
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      if (state[i] === WALL) {
        distance[i] = 0;
      } else {
        let nearest = distance[i];
        if (x > 0) nearest = Math.min(nearest, distance[i - 1] + 1);
        if (y > 0) {
          nearest = Math.min(nearest, distance[i - width] + 1);
          if (x > 0) nearest = Math.min(nearest, distance[i - width - 1] + 1);
          if (x + 1 < width) nearest = Math.min(nearest, distance[i - width + 1] + 1);
        }
        distance[i] = nearest;
      }
    }
  }
  for (let y = height - 1; y >= 0; y -= 1) {
    for (let x = width - 1; x >= 0; x -= 1) {
      const i = y * width + x;
      if (distance[i] === 0) continue;
      let nearest = distance[i];
      if (x + 1 < width) nearest = Math.min(nearest, distance[i + 1] + 1);
      if (y + 1 < height) {
        nearest = Math.min(nearest, distance[i + width] + 1);
        if (x > 0) nearest = Math.min(nearest, distance[i + width - 1] + 1);
        if (x + 1 < width) nearest = Math.min(nearest, distance[i + width + 1] + 1);
      }
      distance[i] = nearest;
    }
  }
  return distance;
}

function findNearbyCore(state, distance, width, height, seed, radius) {
  const seedX = seed % width;
  const seedY = Math.floor(seed / width);
  const side = radius * 2 + 1;
  const visited = new Uint8Array(side * side);
  const queue = [[seed, 0]];
  visited[radius * side + radius] = 1;
  for (let head = 0; head < queue.length; head += 1) {
    const [index, steps] = queue[head];
    if (distance[index] > radius) return index;
    if (steps === radius) continue;
    const x = index % width;
    const y = Math.floor(index / width);
    for (const [dx, dy] of DIRECTIONS) {
      const nx = x + dx;
      const ny = y + dy;
      const localX = nx - seedX + radius;
      const localY = ny - seedY + radius;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height ||
          localX < 0 || localX >= side || localY < 0 || localY >= side) continue;
      const next = ny * width + nx;
      const local = localY * side + localX;
      if (visited[local] || state[next] !== OPEN || !canStep(state, width, x, y, dx, dy)) continue;
      queue.push([next, steps + 1]);
      visited[local] = 1;
    }
  }
  return -1;
}
