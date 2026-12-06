import { getDeployStore } from '@netlify/blobs';

import { getBatch, readPage } from '../../photo-feed.js';

const cache = {
  // Save the last successful batch in a deploy-specific store.
  async save(photos) {
    await getDeployStore('photo-feed').setJSON('last-batch', photos);
  },
  // Load the saved batch after a provider failure.
  async load() {
    return getDeployStore('photo-feed').get('last-batch', { type: 'json' });
  },
};

export const config = { path: '/api/photos' };

// Serve the same feed as the local server.
export default async function photos(request) {
  if (request.method !== 'GET') {
    return new Response(null, { status: 405, headers: { Allow: 'GET' } });
  }

  try {
    const { photos, source } = await getBatch(readPage(new URL(request.url)), cache);
    return Response.json(photos, {
      headers: { 'Cache-Control': 'no-store', 'X-Photo-Source': source },
    });
  } catch (error) {
    console.error(error.message);
    return new Response('Could not load photos.', { status: 502 });
  }
}
