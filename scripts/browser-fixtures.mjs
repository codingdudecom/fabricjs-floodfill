import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cache = fileURLToPath(new URL('../test/.browser-cache/', import.meta.url));
const versions = [
  ['3.4.0', 'fabric.min.js'],
  ['4.6.0', 'fabric.min.js'],
  ['5.2.1', 'fabric.min.js'],
  ['6.9.1', 'index.min.js']
];
await mkdir(cache, { recursive: true });
for (const [version, filename] of versions) {
  const archive = join(cache, `fabric-${version}.tgz`);
  if (!await stat(archive).catch(() => null)) {
    execFileSync('npm', ['pack', 'fabric@' + version, '--pack-destination', cache, '--quiet'], { stdio: 'inherit' });
  }
  const contents = execFileSync('tar', ['-xOf', archive, 'package/dist/' + filename], { maxBuffer: 4 * 1024 * 1024 });
  await writeFile(join(cache, `fabric-${version}.js`), contents);
}
await copyFile(new URL('../node_modules/fabric/dist/index.min.js', import.meta.url), join(cache, 'fabric-7.4.0.js'));
