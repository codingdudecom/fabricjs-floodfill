import { floodFillPixels } from '../src/index.js';

const iterations = 20;
const paint = [167, 139, 250, 255];
for (const [width, height] of [[400, 300], [1600, 1200]]) {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const source = { width, height, data };
  for (const gapClose of [0, 4]) {
    for (let i = 0; i < 5; i += 1) floodFillPixels(source, 0, 0, paint, { gapClose });
    const times = [];
    for (let i = 0; i < iterations; i += 1) {
      const start = performance.now();
      floodFillPixels(source, 0, 0, paint, { gapClose });
      times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    console.log(`${width} × ${height}, gapClose ${gapClose}: ${times[iterations / 2].toFixed(1)} ms median`);
  }
}
