/** The bitmap to sample. Native ImageData satisfies this interface. */
export interface PixelSource {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface PixelFillOptions {
  /** Protect visible pixels with RGB (0, 0, 0) from fills. Default true. */
  ignoreBlack?: boolean;
  /** Maximum RGBA channel difference from the clicked pixel, 0–255. Default 24. */
  tolerance?: number;
  /** Extra range for softening the edge of the region, 0–255. Default 128. */
  edgeTolerance?: number;
  /** Approximate gap size to bridge in sampled pixels, 0–16. Default 0. */
  gapClose?: number;
}

export interface FillOptions extends PixelFillOptions {
  /** Snapshot scale, 1–4. Default 1. */
  multiplier?: number;
}

export interface PixelPatch extends PixelSource {
  x: number;
  y: number;
  pixelCount: number;
  edgePixelCount: number;
}

export interface ViewportPoint {
  x: number;
  y: number;
}

/** A structural type so Fabric 3–5 and Fabric 6+ can use their own types. */
export interface FabricCanvasLike<Image> {
  viewportTransform: readonly number[];
  getWidth(): number;
  getHeight(): number;
  getElement(): HTMLCanvasElement;
  toCanvasElement(multiplier?: number): HTMLCanvasElement;
  add(image: Image): unknown;
  requestRenderAll(): unknown;
}

export interface PaintImageOptions {
  left: number;
  top: number;
  originX: 'left';
  originY: 'top';
  scaleX: number;
  scaleY: number;
  strokeWidth: number;
  selectable: boolean;
  evented: boolean;
  objectCaching: boolean;
}

export type FabricImageConstructor = new (
  element: HTMLCanvasElement, options: PaintImageOptions
) => unknown;

export interface FloodFillOptions<Constructor extends FabricImageConstructor> extends FillOptions {
  ImageClass: Constructor;
}

export interface FillResult<Image> {
  image: Image;
  /** Bounds of the raster patch in scene coordinates. */
  bounds: { left: number; top: number; width: number; height: number };
  pixelCount: number;
  edgePixelCount: number;
}

export interface FloodFill<Image> {
  fillAt(point: ViewportPoint, color: string, options?: FillOptions): FillResult<Image> | null;
  fillFromEvent(event: MouseEvent | PointerEvent | TouchEvent, color: string, options?: FillOptions): FillResult<Image> | null;
}

export declare function floodFillPixels(
  source: PixelSource, x: number, y: number, color: ArrayLike<number>, options?: PixelFillOptions
): PixelPatch | null;

export declare function createFloodFill<Constructor extends FabricImageConstructor>(
  canvas: FabricCanvasLike<InstanceType<Constructor>>, options: FloodFillOptions<Constructor>
): FloodFill<InstanceType<Constructor>>;
