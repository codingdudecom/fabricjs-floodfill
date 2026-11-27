import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const projectPath = '/fabricjs-floodfill/';
const host = '127.0.0.1';
const port = Number(process.env.PORT ?? 4173);
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8'
};

createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    if (pathname === '/' || pathname === projectPath.slice(0, -1)) {
      response.writeHead(302, { Location: projectPath }).end();
      return;
    }

    const testing = pathname.startsWith('/test/');
    const prefix = testing ? '/test/' : projectPath;
    if (!pathname.startsWith(prefix)) throw new Error('Not found');
    const directory = resolve(root, testing ? 'test' : 'docs');
    const relative = decodeURIComponent(pathname.slice(prefix.length)) || 'index.html';
    const filename = resolve(directory, relative);
    if (!filename.startsWith(directory + sep) || !(await stat(filename)).isFile()) {
      throw new Error('Not found');
    }
    response.setHeader('Content-Type', mime[extname(filename)] ?? 'application/octet-stream');
    response.setHeader('Cache-Control', 'no-cache');
    createReadStream(filename).pipe(response);
  } catch {
    response.writeHead(404).end('Not found');
  }
}).listen(port, host, () => {
  console.log(`Preview available at http://${host}:${port}${projectPath}`);
});
