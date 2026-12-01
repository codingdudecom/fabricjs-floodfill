import { Canvas, FabricImage } from './assets/fabric.js';
import { createFloodFill } from './assets/floodfill.js';

const palettes = [
  ['Lilac', '#a78bfa'], ['Violet', '#7549c8'], ['Blue', '#72a6f8'],
  ['Seafoam', '#72d6cc'], ['Mint', '#a4da91'], ['Lemon', '#f5d775'],
  ['Peach', '#f6ac80'], ['Rose', '#f58fac'], ['Berry', '#c55f91'],
  ['Periwinkle', '#a9aaf0'], ['Ink', '#29243e'], ['White', '#ffffff']
];

const swatches = document.querySelector('#swatches');
const colorInput = document.querySelector('#color-input');
const colorValue = document.querySelector('#color-value');
const fillSettings = document.querySelector('#fill-settings');
const ignoreBlack = document.querySelector('#ignore-black');
const gapClose = document.querySelector('#gap-close');
const pageList = document.querySelector('#page-list');
const uploadPhoto = document.querySelector('#upload-photo');
const photoFile = document.querySelector('#photo-file');
const uploadStatus = document.querySelector('#upload-status');
const artTitle = document.querySelector('#art-title');
const stage = document.querySelector('#stage');
const message = document.querySelector('#stage-message');
const sheet = document.querySelector('#sheet');
const feedback = document.querySelector('#feedback');
const undo = document.querySelector('#undo');
const reset = document.querySelector('#reset');
const download = document.querySelector('#download');
const downloadError = document.querySelector('#download-error');

const canvas = new Canvas('drawing', {
  enableRetinaScaling: false,
  selection: false,
  skipTargetFind: true,
  defaultCursor: 'crosshair'
});
const bucket = createFloodFill(canvas, { ImageClass: FabricImage });
let activePage;
let request = 0;
let downloading = false;

function icon(name) {
  const namespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(namespace, 'svg');
  const use = document.createElementNS(namespace, 'use');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', './assets/lucide.svg#' + name);
  svg.append(use);
  return svg;
}

function selectColor(color) {
  colorInput.value = color;
  colorValue.textContent = color.toUpperCase();
  for (const button of swatches.children) {
    button.setAttribute('aria-pressed', String(button.dataset.color === color));
  }
}
for (const [name, color] of palettes) {
  const button = document.createElement('button');
  button.className = 'swatch';
  button.type = 'button';
  button.title = name;
  button.setAttribute('aria-label', name);
  button.dataset.color = color;
  button.style.setProperty('--swatch', color);
  if (['Violet', 'Ink'].includes(name)) button.style.setProperty('--check-color', '#fff');
  button.append(icon('check'));
  button.addEventListener('click', () => selectColor(color));
  swatches.append(button);
}
selectColor(colorInput.value);
colorInput.addEventListener('input', () => selectColor(colorInput.value));

document.addEventListener('click', event => {
  if (fillSettings.open && !fillSettings.contains(event.target)) fillSettings.open = false;
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !fillSettings.open) return;
  fillSettings.open = false;
  fillSettings.querySelector('summary').focus();
});

function updateActions() {
  const hasPaint = Boolean(activePage?.paint.length);
  undo.disabled = !hasPaint;
  reset.disabled = !hasPaint;
  download.disabled = !activePage || downloading;
}

function announce(text) {
  feedback.textContent = text;
}

canvas.on('mouse:down', ({ e }) => {
  if (!activePage || (typeof e.button === 'number' && e.button !== 0)) return;
  try {
    const result = bucket.fillFromEvent(e, colorInput.value, {
      ignoreBlack: ignoreBlack.checked,
      gapClose: gapClose.checked ? 4 : 0
    });
    if (!result) return;
    activePage.paint.push(result.image);
    updateActions();
    announce('Filled area on ' + activePage.title + '.');
  } catch (error) {
    announce(error.message);
    console.error(error);
  }
});

undo.addEventListener('click', () => {
  if (!activePage?.paint.length) return;
  canvas.remove(activePage.paint.pop());
  canvas.requestRenderAll();
  updateActions();
  announce('Undid the last fill.');
});

reset.addEventListener('click', () => {
  if (!activePage?.paint.length) return;
  for (const patch of activePage.paint) canvas.remove(patch);
  activePage.paint.length = 0;
  canvas.requestRenderAll();
  updateActions();
  announce('Cleared all fills on ' + activePage.title + '.');
});

download.addEventListener('click', async () => {
  if (!activePage || downloading) return;
  const filename = activePage.title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').trim() || 'Coloring page';
  downloading = true;
  downloadError.hidden = true;
  updateActions();

  try {
    const snapshot = canvas.toCanvasElement(1);
    const png = await new Promise((resolve, reject) => {
      snapshot.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error('Could not encode the canvas.'));
      }, 'image/png');
    });
    const url = URL.createObjectURL(png);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename + '-colored.png';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  } catch (error) {
    downloadError.textContent = 'Could not download this page. Please try again.';
    downloadError.hidden = false;
    console.error(error);
  } finally {
    downloading = false;
    updateActions();
  }
});

function showMessage(text, loading) {
  sheet.hidden = true;
  message.hidden = false;
  message.textContent = text;
  stage.setAttribute('aria-busy', String(loading));
}

async function decodeImage(src) {
  const image = new Image();
  if (!src.startsWith('data:') && new URL(src).origin !== location.origin) {
    image.crossOrigin = 'anonymous';
  }
  image.src = src;
  await image.decode();
  return image;
}

async function loadPage(page) {
  if (activePage === page) return;
  const currentRequest = ++request;
  activePage = undefined;
  downloadError.hidden = true;
  updateActions();
  for (const button of pageList.children) {
    button.setAttribute('aria-pressed', String(button === page.button));
  }
  artTitle.textContent = page.title;
  showMessage('Loading ' + page.title + '…', true);

  try {
    page.image ??= await decodeImage(page.src);
    if (currentRequest !== request) return;

    const { naturalWidth, naturalHeight } = page.image;
    const scale = Math.min(1, 1500 / Math.max(naturalWidth, naturalHeight));
    const width = Math.max(1, Math.round(naturalWidth * scale));
    const height = Math.max(1, Math.round(naturalHeight * scale));
    const aspect = width / height;
    sheet.style.setProperty('--page-ratio', String(aspect));
    sheet.style.setProperty('--sheet-width', Math.min(685, 500 * aspect) + 'px');

    canvas.clear();
    canvas.setDimensions({ width, height });
    canvas.backgroundColor = '#fff';
    canvas.add(new FabricImage(page.image, {
      left: 0, top: 0, originX: 'left', originY: 'top',
      scaleX: width / naturalWidth, scaleY: height / naturalHeight,
      selectable: false, evented: false
    }));
    for (const patch of page.paint) canvas.add(patch);
    canvas.getElement().setAttribute('aria-label', page.title + (page.description ? '. ' + page.description : ''));
    message.hidden = true;
    sheet.hidden = false;
    canvas.calcOffset();
    canvas.requestRenderAll();
    stage.setAttribute('aria-busy', 'false');
    activePage = page;
    updateActions();
  } catch (error) {
    if (currentRequest !== request) return;
    showMessage('This page could not load. Choose another page or check its image path in images.json.', false);
    console.error(error);
  }
}

function addPage(page) {
  const button = document.createElement('button');
  button.className = 'page-choice';
  button.type = 'button';
  button.setAttribute('aria-pressed', 'false');
  const thumbnail = document.createElement('img');
  thumbnail.src = page.src;
  thumbnail.alt = '';
  const title = document.createElement('span');
  title.textContent = page.title;
  button.append(thumbnail, title, icon('check'));
  button.addEventListener('click', () => loadPage(page));
  page.button = button;
  pageList.append(button);
}

function readPhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(reader.result), { once: true });
    reader.addEventListener('error', () => reject(reader.error), { once: true });
    reader.addEventListener('abort', () => reject(new Error('Photo reading was canceled.')), { once: true });
    reader.readAsDataURL(file);
  });
}

uploadPhoto.addEventListener('click', () => photoFile.click());
photoFile.addEventListener('change', async () => {
  const file = photoFile.files[0];
  photoFile.value = '';
  if (!file || uploadPhoto.disabled) return;
  uploadPhoto.disabled = true;
  uploadStatus.textContent = 'Opening photo…';
  try {
    if (file.type && !file.type.startsWith('image/')) throw new Error('Expected an image file.');
    const src = await readPhoto(file);
    const image = await decodeImage(src);
    const title = file.name.replace(/\.[^.]+$/, '').trim() || 'My photo';
    const page = { title, src, image, paint: [] };
    addPage(page);
    pageList.scrollTop = pageList.scrollHeight;
    await loadPage(page);
    uploadStatus.textContent = '';
  } catch {
    uploadStatus.textContent = 'Could not open this photo. Choose a supported image such as a PNG or JPEG.';
  } finally {
    uploadPhoto.disabled = false;
  }
});

async function init() {
  const manifestUrl = new URL('./images.json', import.meta.url);
  const response = await fetch(manifestUrl);
  if (!response.ok) throw new Error('Could not load images.json.');
  const manifest = await response.json();
  if (!Array.isArray(manifest)) throw new Error('images.json must contain an array.');
  const pages = [];
  for (const entry of manifest) {
    if (typeof entry?.title !== 'string' || !entry.title.trim() ||
        typeof entry.src !== 'string' || !entry.src.trim()) continue;
    let path;
    try {
      path = new URL(entry.src, manifestUrl);
    } catch {
      continue;
    }
    if (path.protocol !== 'https:' && path.protocol !== 'http:') continue;
    const page = {
      title: entry.title, src: path.href,
      description: typeof entry.description === 'string' ? entry.description : '',
      paint: []
    };
    pages.push(page);

    addPage(page);
  }

  if (request !== 0) return;
  if (pages.length === 0) {
    showMessage('No coloring pages found. Upload a photo to get started.', false);
    return;
  }
  await loadPage(pages[0]);
}

init().catch(error => {
  if (request === 0) showMessage('Coloring pages could not load. You can still upload a photo.', false);
  console.error(error);
});
