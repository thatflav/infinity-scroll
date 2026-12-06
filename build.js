import { copyFile, cp } from 'node:fs/promises';

const dist = new URL('./dist/', import.meta.url);
await cp(new URL('./public/', import.meta.url), dist, { recursive: true });

for (const file of ['three.module.js', 'three.core.js']) {
  await copyFile(new URL('./node_modules/three/build/' + file, import.meta.url), new URL(file, dist));
}
