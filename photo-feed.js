import { fetchUnsplash, fetchCommons, fetchOpenverse } from './photo-sources.js';

// Treat missing or invalid page numbers as the first page.
export function readPage(url) {
  const page = Number(url.searchParams.get('page'));
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

// Try live providers in order, then read the last good batch.
export async function getBatch(page, cache) {
  const count = page === 1 ? 5 : 30;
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
      await cache.save(photos);
    } catch (error) {
      console.error('Photo cache write failed:', error.message);
    }
    return { photos, source: sources.join(', ') };
  }

  const saved = await cache.load();
  if (!saved?.length) throw new Error('No photos available from the providers or cache');
  return { photos: saved, source: 'cache' };
}

