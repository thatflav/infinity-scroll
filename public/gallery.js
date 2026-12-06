const gallery = document.querySelector('#gallery');
const status = document.querySelector('#status');
const sentinel = document.querySelector('#sentinel');
const seen = new Set();
let nextPage = 1;
let loading = false;

// Accept only secure provider links and image URLs.
function httpsUrl(value) {
  const url = URL.canParse(value) ? new URL(value) : null;
  return url?.protocol === 'https:' ? url : null;
}

// Build an external link and identify referrals to Unsplash.
function externalLink(destination, label = '') {
  if (destination.hostname === 'unsplash.com') {
    destination.searchParams.set('utm_source', 'infinity_scroll_2');
    destination.searchParams.set('utm_medium', 'referral');
  }

  const link = document.createElement('a');
  link.href = destination.href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = label;
  return link;
}

// Reserve the image space and credit Unsplash photographers.
function renderPhoto(photo) {
  const destination = httpsUrl(photo.source);
  const preview = httpsUrl(photo.image);
  if (!destination || !preview) return null;

  const unsplash = destination.hostname === 'unsplash.com';
  const photographer = httpsUrl(photo.photographerUrl);
  // Older cached Unsplash photos did not store their credit details.
  if (unsplash && (!photo.photographer || photographer?.hostname !== 'unsplash.com')) return null;

  const figure = document.createElement('figure');
  const link = externalLink(destination);
  link.className = 'photo';
  link.style.backgroundColor = photo.color || '#262923';

  const image = document.createElement('img');
  image.alt = photo.description;
  image.width = photo.width;
  image.height = photo.height;
  image.loading = seen.size === 0 ? 'eager' : 'lazy';
  image.decoding = 'async';
  image.addEventListener('load', () => image.classList.add('is-loaded'), { once: true });
  image.addEventListener('error', () => figure.remove(), { once: true });
  image.src = preview.href;
  link.append(image);
  figure.append(link);

  if (unsplash) {
    const caption = document.createElement('figcaption');
    const unsplashLink = externalLink(new URL('https://unsplash.com/'));
    unsplashLink.className = 'credit-logo';
    const logo = document.createElement('img');
    logo.src = '/unsplash.svg';
    logo.alt = 'Unsplash';
    logo.width = 12;
    logo.height = 12;
    unsplashLink.append(logo);
    caption.append('Photo by ', externalLink(photographer, photo.photographer), ' on ', unsplashLink);
    figure.append(caption);
  }

  return figure;
}

// Append valid photos that have not appeared during this visit.
function appendPhotos(batch) {
  const fragment = document.createDocumentFragment();
  for (const photo of batch) {
    if (seen.has(photo.id)) continue;
    const figure = renderPhoto(photo);
    if (!figure) continue;
    seen.add(photo.id);
    fragment.append(figure);
  }
  const count = fragment.childElementCount;
  gallery.append(fragment);
  return count;
}

// Start loading shortly before the visitor reaches the end.
const observer = new IntersectionObserver(entries => {
  if (entries.at(-1)?.isIntersecting) loadPhotos();
}, { rootMargin: '700px 0px' });

// Load a batch, skipping up to one page of repeats.
async function loadPhotos() {
  if (loading) return;
  loading = true;
  observer.unobserve(sentinel);
  status.textContent = 'Loading photos…';

  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await fetch(`/api/photos?page=${nextPage}`);
      if (!response.ok) throw new Error('Photo request failed');

      const added = appendPhotos(await response.json());
      if (response.headers.get('X-Photo-Source') === 'cache') {
        status.textContent = added
          ? 'New photos are unavailable. Showing the last saved batch.'
          : 'New photos are unavailable. Refresh the page to try again.';
        return;
      }

      nextPage++;
      if (added) {
        status.textContent = '';
        observer.observe(sentinel);
        return;
      }
    }

    status.textContent = 'No new photos in this batch. Refresh the page to start a new feed.';
  } catch {
    status.textContent = "Couldn't load photos. Refresh the page to try again.";
  } finally {
    loading = false;
  }
}

loadPhotos();
