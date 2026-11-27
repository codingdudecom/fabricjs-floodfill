import { floodFillPixels } from './pixels.js';

export { floodFillPixels };

/**
 * Create a paint bucket for an existing Fabric canvas. Use the same Fabric
 * image constructor that created the host canvas.
 */
export function createFloodFill(canvas, { ImageClass, ...defaults } = {}) {
  if (!canvas || typeof canvas.toCanvasElement !== 'function' || typeof ImageClass !== 'function') {
    throw new TypeError('Pass a Fabric canvas and its ImageClass (fabric.Image or FabricImage).');
  }

  let colorContext;

  function fillAt(point, cssColor, options = {}) {
    const settings = { ...defaults, ...options };
    const multiplier = settings.multiplier ?? 1;
    if (!Number.isFinite(multiplier) || multiplier < 1 || multiplier > 4) {
      throw new RangeError('multiplier must be a number from 1 to 4.');
    }
    const x = point.x;
    const y = point.y;
    if (!Number.isFinite(x) || !Number.isFinite(y) ||
        x < 0 || y < 0 || x >= canvas.getWidth() || y >= canvas.getHeight()) {
      return null;
    }
    const [zoom, skewY, skewX, scaleY, offsetX, offsetY] = canvas.viewportTransform;
    if (!(zoom > 0) || scaleY !== zoom || skewX !== 0 || skewY !== 0) {
      throw new RangeError('Flood fill supports pan and uniform positive viewport zoom.');
    }

    const ownerDocument = canvas.getElement().ownerDocument;
    colorContext ??= newContext(ownerDocument, 1, 1);
    const rgba = readColor(colorContext, cssColor);
    if (rgba[3] === 0) return null;

    const snapshot = canvas.toCanvasElement(multiplier);
    const context = snapshot.getContext('2d');
    if (!context || snapshot.width === 0 || snapshot.height === 0) return null;

    let source;
    try {
      source = context.getImageData(0, 0, snapshot.width, snapshot.height);
    } catch (error) {
      if (error.name !== 'SecurityError') throw error;
      const readableError = new Error('Flood fill needs readable artwork. Use same-origin images or load them with CORS.');
      readableError.cause = error;
      throw readableError;
    }

    const patch = floodFillPixels(source, x * multiplier, y * multiplier, rgba, settings);
    if (!patch) return null;

    const texture = newContext(ownerDocument, patch.width, patch.height);
    const pixels = texture.createImageData(patch.width, patch.height);
    pixels.data.set(patch.data);
    texture.putImageData(pixels, 0, 0);
    const pixelScale = 1 / (multiplier * zoom);
    const bounds = {
      left: (patch.x / multiplier - offsetX) / zoom,
      top: (patch.y / multiplier - offsetY) / zoom,
      width: patch.width * pixelScale,
      height: patch.height * pixelScale
    };

    const image = new ImageClass(texture.canvas, {
      left: bounds.left,
      top: bounds.top,
      originX: 'left',
      originY: 'top',
      scaleX: pixelScale,
      scaleY: pixelScale,
      strokeWidth: 0,
      selectable: false,
      evented: false,
      objectCaching: false
    });
    canvas.add(image);
    canvas.requestRenderAll();
    return { image, bounds, pixelCount: patch.pixelCount, edgePixelCount: patch.edgePixelCount };
  }

  function fillFromEvent(event, color, options) {
    const pointer = typeof canvas.getViewportPoint === 'function'
      ? canvas.getViewportPoint(event)
      : canvas.getPointer(event, true);
    return fillAt(pointer, color, options);
  }

  return { fillAt, fillFromEvent };
}

function newContext(document, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Flood fill requires a 2D canvas context.');
  return context;
}

function readColor(context, cssColor) {
  if (typeof cssColor !== 'string') throw new TypeError('Pass a CSS color string.');
  context.fillStyle = '#010203';
  context.fillStyle = cssColor;
  const color = context.fillStyle;
  context.fillStyle = '#040506';
  context.fillStyle = cssColor;
  if (context.fillStyle !== color) throw new TypeError('Invalid CSS color: ' + cssColor);
  context.clearRect(0, 0, 1, 1);
  context.fillRect(0, 0, 1, 1);
  return context.getImageData(0, 0, 1, 1).data;
}
