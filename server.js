import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';

import { fetchUnsplash, fetchCommons, fetchOpenverse } from './photo-sources.js';

const assets = new Map([
  ['/', ['./public/index.html', 'text/html']],
  ['/style.css', ['./public/style.css', 'text/css']],
  ['/gallery.js', ['./public/gallery.js', 'text/javascript']],
  ['/flag.js', ['./public/flag.js', 'text/javascript']],
  ['/three.module.js', ['./node_modules/three/build/three.module.js', 'text/javascript']],
  ['/three.core.js', ['./node_modules/three/build/three.core.js', 'text/javascript']],
]);

const port = Number(process.env.PORT || 4173);
const cacheDirectory = new URL('./.cache/', import.meta.url);
const cacheFile = new URL('photos.json', cacheDirectory);

// Replace the previous cache atomically.
async function saveBatch(batch) {
  await mkdir(cacheDirectory, { recursive: true });
  const temporary = new URL(randomUUID() + '.tmp', cacheDirectory);
  try {
    await writeFile(temporary, JSON.stringify(batch));
    await rename(temporary, cacheFile);
  } finally {
    await rm(temporary, { force: true });
  }
}

// Try live providers in order, then read the last good batch.
async function getBatch(count, page) {
  const photos = [];
  const sources = [];
  const providers = [
    ['unsplash', fetchUnsplash],
    ['commons', fetchCommons],
    ['openverse', fetchOpenverse],
  ];
  for (const [source, fetchBatch] of providers) {
    try {
      const batch = await fetchBatch(count - photos.length, page);
      if (!batch.length) continue;
      photos.push(...batch);
      sources.push(source);
      if (source === 'unsplash' || photos.length >= count) break;
    } catch (error) {
      console.error(source + ': ' + error.message);
    }
  }

  if (photos.length) {
    try {
      await saveBatch(photos);
    } catch (error) {
      console.error('Photo cache write failed:', error.message);
    }
    return { photos, source: sources.join(', ') };
  }

  return { photos: JSON.parse(await readFile(cacheFile, 'utf8')), source: 'cache' };
}

// Serve the photo API and explicitly listed assets over loopback.
async function handleRequest(request, response) {
  if (request.method !== 'GET') {
    response.writeHead(405, { Allow: 'GET' }).end();
    return;
  }

  try {
    const url = new URL(request.url, 'http://localhost');
    if (url.pathname === '/api/photos') {
      const requestedPage = Number(url.searchParams.get('page'));
      const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
      const { photos, source } = await getBatch(page === 1 ? 5 : 30, page);

      response.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Photo-Source': source,
      });
      response.end(JSON.stringify(photos));
      return;
    }

    const asset = assets.get(url.pathname);
    if (!asset) {
      response.writeHead(404).end();
      return;
    }
    const [file, type] = asset;
    const body = await readFile(new URL(file, import.meta.url));
    response.writeHead(200, { 'Content-Type': type + '; charset=utf-8' }).end(body);
  } catch (error) {
    console.error(error.message);
    response.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Could not load photos.');
  }
}

createServer(handleRequest).listen(port, '127.0.0.1', () => {
  console.log('Infinity Scroll is running at http://127.0.0.1:' + port);
});
