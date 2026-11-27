import { createFloodFill } from '../fabricjs-floodfill/assets/floodfill.js';

const versions = ['3.4.0', '4.6.0', '5.2.1', '6.9.1', '7.4.0'];
const results = document.getElementById('results');
const summary = document.getElementById('summary');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function load(version) {
  const frame = document.createElement('iframe');
  frame.title = 'Fabric.js ' + version + ' test canvas';
  document.getElementById('canvases').append(frame);
  const frameDocument = frame.contentDocument;
  const script = frameDocument.createElement('script');
  script.src = new URL('./.browser-cache/fabric-' + version + '.js', import.meta.url);
  await new Promise((resolve, reject) => {
    script.onload = resolve;
    script.onerror = () => reject(new Error('Run npm run browser:fixtures to prepare the browser builds.'));
    frameDocument.head.append(script);
  });
  const fabric = frame.contentWindow.fabric;
  assert(fabric?.version === version, 'Loaded wrong version: ' + fabric?.version);
  return frame.contentWindow;
}

function makeBitmap(document, width, height) {
  const bitmap = document.createElement('canvas');
  bitmap.width = width;
  bitmap.height = height;
  const context = bitmap.getContext('2d');
  context.fillRect(0, 0, width, height);
  return bitmap;
}

function pixel(canvas, x, y) {
  const snapshot = canvas.toCanvasElement(1);
  return Array.from(snapshot.getContext('2d').getImageData(x, y, 1, 1).data);
}

function checkPixel(canvas, x, y, expected, message) {
  const actual = pixel(canvas, x, y);
  assert(actual.join() === expected.join(), message + ' (got ' + actual.join() + ')');
}

function exercise({ fabric, document, MouseEvent }) {
  const ImageClass = fabric.FabricImage ?? fabric.Image;
  if (fabric.config) fabric.config.devicePixelRatio = 2;
  else fabric.devicePixelRatio = 2;

  const element = document.createElement('canvas');
  document.body.append(element);
  const canvas = new fabric.Canvas(element, {
    width: 200, height: 160, backgroundColor: '#fff', enableRetinaScaling: true
  });
  const base = { originX: 'left', originY: 'top', strokeWidth: 0 };
  const wall = new ImageClass(makeBitmap(document, 4, 64), { ...base, left: 40, top: 40 });
  canvas.add(wall);
  canvas.add(new fabric.Path('M 40 42 L 112 42', {
    left: 38, top: 40, originX: 'left', originY: 'top', strokeWidth: 4,
    fill: '', stroke: '#000'
  }));
  const right = new fabric.Rect({ ...base, left: 108, top: 40, width: 4, height: 64, fill: '#000' });
  canvas.add(right);
  canvas.add(new fabric.Rect({ ...base, left: 40, top: 100, width: 72, height: 4, fill: '#000' }));
  canvas.setViewportTransform([1.25, 0, 0, 1.25, 24, 18]);
  canvas.setDimensions({ width: '145px', height: '116px' }, { cssOnly: true });
  canvas.setActiveObject(right);
  canvas.renderAll();
  assert(canvas.getRetinaScaling() === 2 && element.width === 400, 'High-DPI setup did not apply');

  const white = [255, 255, 255, 255];
  const rose = [235, 72, 86, 255];
  const blue = [30, 101, 240, 255];
  const bucket = createFloodFill(canvas, { ImageClass, edgeTolerance: 0, tolerance: 0 });
  const originalCount = canvas.getObjects().length;
  const direct = bucket.fillAt({ x: 100, y: 95 }, '#eb4856');
  assert(direct && direct.pixelCount > 4000 && direct.pixelCount < 7000, 'Mixed contour did not contain fill');
  assert(canvas.getActiveObject() === right, 'The fill disturbed the active selection');
  assert(!direct.image.selectable && !direct.image.evented, 'The fill captured editing controls');
  checkPixel(canvas, 100, 95, rose, 'Interior paint failed under pan, zoom, and DPR');
  checkPixel(canvas, 60, 95, white, 'Paint escaped the mixed-object boundary');
  assert(bucket.fillAt({ x: 100, y: 95 }, '#eb4856') === null, 'Same-color click added a patch');

  canvas.discardActiveObject();
  const rect = canvas.upperCanvasEl.getBoundingClientRect();
  const mouse = new MouseEvent('mousedown', {
    clientX: rect.left + 100 * rect.width / 200,
    clientY: rect.top + 95 * rect.height / 160
  });
  const eventFill = bucket.fillFromEvent(mouse, 'rgb(30, 101, 240)', { multiplier: 2 });
  assert(eventFill && canvas.getObjects().length === originalCount + 2, 'Prior fill did not act as the new seed');
  checkPixel(canvas, 100, 95, blue, 'Scaled CSS click missed the red region');
  checkPixel(canvas, 60, 95, white, 'CSS click selected pixels outside the intended region');

  wall.set({ left: 15 });
  wall.setCoords();
  canvas.renderAll();
  checkPixel(canvas, 100, 95, blue, 'Moving the wall also moved the paint');
  checkPixel(canvas, 60, 95, white, 'The paint was recomputed after moving a wall');

  canvas.clear();
  canvas.backgroundColor = '#fff';
  canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
  canvas.overlayImage = new ImageClass(makeBitmap(document, 4, 160), { ...base, left: 85, top: 0 });
  const overlay = bucket.fillAt({ x: 42, y: 80 }, '#eb4856');
  assert(overlay && overlay.pixelCount < 15500, 'The visible canvas overlay did not define a boundary');
  checkPixel(canvas, 42, 80, rose, 'Painting beside the overlay failed');
  checkPixel(canvas, 86, 80, [0, 0, 0, 255], 'The overlay was disturbed');
  checkPixel(canvas, 110, 80, white, 'The bucket leaked across a visible overlay');
  canvas.renderAll();
}

let passed = 0;
for (const version of versions) {
  const item = document.createElement('li');
  try {
    exercise(await load(version));
    item.textContent = 'PASS Fabric.js ' + version;
    passed += 1;
  } catch (error) {
    item.textContent = 'FAIL Fabric.js ' + version + ' — ' + error.message;
    console.error(error);
  }
  results.append(item);
}
summary.textContent = passed + ' / ' + versions.length + ' releases passed';
