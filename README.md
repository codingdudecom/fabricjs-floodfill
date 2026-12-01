# Fabric.js Flood Fill

A paint bucket for existing Fabric.js canvases. Click inside a contour to recolor a connected region. Images, shapes, strokes, and earlier fills all contribute to the visible boundary. The library adds each fill as a separate Fabric image, so the paint stays in place when the original objects move.

[Try the coloring studio](https://codingdudecom.github.io/fabricjs-floodfill/) · [Star on GitHub](https://github.com/codingdudecom/fabricjs-floodfill) · [Make a free personalized coloring page with MockoFun](https://www.mockofun.com/template/free-personalized-name-coloring-pages/)

[<img src="docs/assets/moonlit-garden.png" alt="Moonlit Garden, a coloring page with a crescent moon, hills, and flowers" width="425">](https://codingdudecom.github.io/fabricjs-floodfill/)

## Install

### Use a script tag

Copy [`floodfill.global.js`](docs/assets/floodfill.global.js) into your site. Load it after your existing Fabric.js script and use `FabricFloodFill.createFloodFill` with your existing canvas.

```html
<script src="./floodfill.global.js"></script>
<script>
  const bucket = FabricFloodFill.createFloodFill(canvas, {
    ImageClass: fabric.FabricImage || fabric.Image
  });

  canvas.on('mouse:down', function ({ e }) {
    if (e.button > 0) return;
    bucket.fillFromEvent(e, '#a78bfa');
  });
</script>
```

The script also ships in the npm package at `dist/floodfill.global.js`. When GitHub Pages is published, you can load the [hosted script](https://codingdudecom.github.io/fabricjs-floodfill/assets/floodfill.global.js).

### Use a package or ES module

Install from the GitHub repository. Keep the Fabric.js version your app already uses. The library has zero runtime dependencies and exposes ESM, CommonJS, and TypeScript declarations.

```bash
npm install git+https://github.com/codingdudecom/fabricjs-floodfill.git
```

A browser app can also import the standalone ESM bundle directly. The preview hosts it at [assets/floodfill.js](https://codingdudecom.github.io/fabricjs-floodfill/assets/floodfill.js). You can copy that file into your own app for self-hosting.

## Add it to a canvas

Give the bucket your existing Fabric canvas and its image constructor. Call it from the handler for your paint tool.

```js
import { FabricImage } from 'fabric';
import { createFloodFill } from 'fabricjs-floodfill';

const bucket = createFloodFill(canvas, { ImageClass: FabricImage });
let selectedColor = '#a78bfa';

function paint({ e }) {
  if (e.button > 0) return;
  const result = bucket.fillFromEvent(e, selectedColor);
  // Hand result.image to your app's history if a patch was added.
}

canvas.on('mouse:down', paint);
// When leaving bucket mode, call canvas.off('mouse:down', paint).
```

For Fabric 3–5, pass `ImageClass: fabric.Image` from the host's Fabric namespace. Fabric 6–7 uses the named `FabricImage` export. A host editor can disable object selection or drawing mode while its bucket tool is active.

```js
const result = bucket.fillAt({ x: 120, y: 80 }, '#56bfc7', { gapClose: 4 });
if (result) {
  console.log(result.pixelCount, result.bounds);
  // To undo this fill, call canvas.remove(result.image).
}
```

### API

| API | Behavior |
| --- | --- |
| `createFloodFill(canvas, { ImageClass, ...defaults })` | Creates a bucket using the host app’s Fabric image class. Options can be set here and overridden for an individual fill. |
| `bucket.fillFromEvent(event, color, options?)` | Takes the native mouse, pointer, or touch event, such as Fabric’s `event.e`, and accounts for the rendered canvas size. |
| `bucket.fillAt({ x, y }, color, options?)` | Uses logical viewport coordinates, measured in Fabric canvas units from the visible top-left. Accepts a CSS color and returns `{ image, bounds, pixelCount, edgePixelCount }`. Bounds are in scene coordinates. |
| `floodFillPixels(source, x, y, rgba, options?)` | Runs the pixel algorithm without Fabric. Accepts a bitmap with `width`, `height`, and RGBA `data`, such as `ImageData`. Returns a cropped patch with `x`, `y`, `width`, `height`, `data`, and the two pixel counts. The input bitmap is unchanged. |

A fill that starts outside the canvas, starts on a protected black pixel, uses a transparent color, or matches the seed’s existing opaque color returns `null`. Each successful Fabric fill adds a non-interactive image to the object stack. The host app owns undo, redo, and saving.

### Fill settings

| Option | Default | Effect |
| --- | ---: | --- |
| `tolerance` | `24` | Maximum channel difference from the clicked pixel. Raise it to include near-matching shades. Accepts `0–255`. |
| `edgeTolerance` | `128` | Extends color into nearby softened edge pixels while preserving their shading. Set `0` for hard edges. Accepts `0–255`. |
| `ignoreBlack` | `true` | Treats visible pixels with RGB `(0, 0, 0)` as protected contours, including during edge softening. Set `false` to allow recoloring them. |
| `gapClose` | `0` | Bridges small breaks in contours without drawing a new line. Start near `2–4` for scanned art. The approximate gap size is measured in sampled pixels and depends on the shape of the opening. Accepts `0–16`. |
| `multiplier` | `1` | Samples the Fabric snapshot at a higher resolution to retain thin details or produce sharper paint at higher DPI. It also increases the number of pixels processed. Accepts `1–4` on the Fabric adapter. |

The bucket uses a scanline fill with four-way connectivity. Selection handles are excluded from the sample. The visible viewport bounds the fill, and normal pan and uniform zoom are supported. Fabric’s canvas-level overlay renders above regular objects. It can define a boundary and can cover paint underneath it. For remote images, the source must permit CORS and your app must load the image with the corresponding cross-origin setting. Older Fabric export behavior can also affect how certain canvas features, such as pattern backgrounds, are sampled.

## Run and publish the preview

The static demo in `docs/` ships with its Fabric build, Lucide icons, and three starter coloring pages. To try the checked-in preview over HTTP, run `npm run dev` and open [the local preview](http://127.0.0.1:4173/fabricjs-floodfill/). After changing library source or preview dependencies, run `npm ci` to install dependencies and rebuild the demo assets, or `npm run build` if dependencies are already installed.

Open the gear beside **Colors** to find **Ignore black** and **Close small gaps**. **Ignore black** starts on. Turn it off to color black areas. Use **Upload photo** to color your own image in the preview. FileReader opens the selected file in your browser. Use **Download** to save the current page and its fills as a PNG at the preview’s canvas resolution. Imported photos and their edits are kept until you reload or close the page.

After you push the repository, open **Settings → Pages**. Choose **Deploy from a branch**, select your default branch and the **`/docs`** folder, then save. Once GitHub finishes the deployment, open [the GitHub Pages preview](https://codingdudecom.github.io/fabricjs-floodfill/). [GitHub Pages documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

### Add your MockoFun pages

1. Export your coloring pages as PNGs and copy them into [`docs/assets/`](docs/assets/).
2. Add or replace entries in [`docs/images.json`](docs/images.json). Paths are relative to that file. The first entry is the default page, and `description` is optional.
3. Commit the images and manifest together. GitHub Pages can serve the new pages directly.

```json
[
  {
    "title": "Emma’s Coloring Page",
    "src": "assets/emma.png",
    "description": "Emma’s name surrounded by flowers."
  }
]
```

[Create a personalized name coloring page with MockoFun](https://www.mockofun.com/template/free-personalized-name-coloring-pages/).

## Development

- `npm test` exercises region connectivity, gap closing, transparency, edge shading, and no-op behavior.
- `npm run browser:fixtures` prepares the pinned Fabric browser builds. Start `npm run dev` and open [the compatibility matrix](http://127.0.0.1:4173/test/browser.html). It checks **3.4.0, 4.6.0, 5.2.1, 6.9.1, and 7.4.0** with mixed artwork, visible overlays, earlier fills, active selection, moved boundaries, and a CSS-scaled high-DPI canvas under pan and zoom.
- `npm run benchmark` times the pixel algorithm on solid regions and prints medians for 20 runs. On an Apple silicon Mac running Node 22, the default fill took about **2 ms at 400 × 300** and **33 ms at 1600 × 1200**. With `gapClose: 4`, the same runs took about **4 ms** and **57 ms**. These timings exclude Fabric rendering and canvas readback.

The library is [MIT licensed](LICENSE). The static preview includes notices for [Fabric.js](docs/assets/fabric.LICENSE.txt) and [Lucide](docs/assets/lucide.LICENSE.txt).
