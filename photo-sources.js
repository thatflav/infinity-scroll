const accessKey = process.env.UNSPLASH_ACCESS_KEY;
const unsplashCooldownMs = 5 * 60 * 1000;
let unsplashCooldownUntil = 0;

const userAgent = 'InfinityScrollJapan/0.1 (local photo gallery)';
const publicDomainLicenses = new Set(['cc0', 'pdm', 'public domain', 'cc0 1.0']);
const japanScenes = 'Japan landscape';
const nonPhotoTitle = /\b(postmarks?|stamps?|arboretum|collotypes?|illustrations?|maps?|basemap|paintings?|woodblocks?|museum of art|muromachi period)\b/i;

// Require a wide image with desktop-friendly dimensions.
function isLandscape(width, height) {
  return width >= 1600 && height > 0 && width > height;
}

// Fetch API data with a timeout.
async function requestJson(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(6000),
    headers: { 'User-Agent': userAgent },
  });
  if (!response.ok) throw new Error(url.hostname + ' returned HTTP ' + response.status);
  return response.json();
}

// Fetch one random batch and back off when rate-limited.
export async function fetchUnsplash(count) {
  if (!accessKey || Date.now() < unsplashCooldownUntil) return [];

  const endpoint = new URL('https://api.unsplash.com/photos/random');
  endpoint.search = new URLSearchParams({
    query: 'Japan',
    count: String(count),
    orientation: 'landscape',
    content_filter: 'high',
  });
  const upstream = await fetch(endpoint, {
    headers: { Authorization: 'Client-ID ' + accessKey, 'Accept-Version': 'v1' },
    signal: AbortSignal.timeout(12000),
  });
  if (upstream.status === 429 || (upstream.status === 403
    && upstream.headers.get('x-ratelimit-remaining') === '0')) {
    unsplashCooldownUntil = Date.now() + unsplashCooldownMs;
  }
  if (!upstream.ok) throw new Error('Unsplash returned HTTP ' + upstream.status);
  const photos = await upstream.json();
  return photos.filter(photo => photo.user?.name && photo.user.links?.html).map(photo => ({
    id: photo.id,
    width: photo.width,
    height: photo.height,
    image: photo.urls.regular,
    color: /^#[\da-f]{6}$/i.test(photo.color) ? photo.color : '#262923',
    description: photo.alt_description || photo.description || 'Landscape photograph of Japan',
    source: photo.links.html,
    photographer: photo.user.name,
    photographerUrl: photo.user.links.html,
  }));
}

// Find Commons previews and screen out restricted files.
export async function fetchCommons(count, page) {
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  url.search = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    generator: 'search',
    gsrsearch: 'Japan landscape filetype:bitmap -postmark -stamp -Minnesota -collotype -illustration',
    gsrnamespace: '6',
    gsrlimit: '40',
    gsroffset: String((page - 1) * 40),
    prop: 'imageinfo',
    iiprop: 'url|size|extmetadata',
    iiurlwidth: '1280',
    iiextmetadatafilter: 'LicenseShortName|Restrictions',
  });
  const result = await requestJson(url);
  const photos = (result.query?.pages ?? []).flatMap(entry => {
    const file = entry.imageinfo?.[0];
    const license = file?.extmetadata?.LicenseShortName?.value?.toLowerCase();
    if (!file?.thumburl || !file.descriptionurl || nonPhotoTitle.test(entry.title)
      || !publicDomainLicenses.has(license) || file.extmetadata?.Restrictions?.value
      || !isLandscape(file.width, file.height)) return [];
    return [{
      id: 'commons:' + entry.pageid,
      width: file.width,
      height: file.height,
      image: file.thumburl,
      source: file.descriptionurl,
      description: entry.title.replace(/^File:/, '').replace(/\.[^.]+$/, ''),
    }];
  });
  return photos.slice(0, count);
}

// Find openly licensed photo previews through Openverse.
export async function fetchOpenverse(count, page) {
  const url = new URL('https://api.openverse.org/v1/images/');
  url.search = new URLSearchParams({
    q: japanScenes,
    category: 'photograph',
    aspect_ratio: 'wide',
    size: 'large',
    license: 'cc0,pdm',
    mature: 'false',
    page: String(page),
    page_size: '20',
  });
  const result = await requestJson(url);
  return (result.results ?? []).filter(photo =>
    publicDomainLicenses.has(photo.license) && !photo.mature
    && photo.thumbnail && photo.foreign_landing_url
    && isLandscape(photo.width, photo.height),
  ).slice(0, count).map(photo => ({
    id: 'openverse:' + photo.id,
    width: photo.width,
    height: photo.height,
    image: photo.thumbnail,
    source: photo.foreign_landing_url,
    description: photo.title || 'Landscape photograph of Japan',
  }));
}
