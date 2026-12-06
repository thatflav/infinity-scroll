# Scroll Through Japan

Scroll Through Japan is a local, desktop-first photo gallery for discovering landscape photos of Japan. One continuous feed takes you through city streets, mountain towns, coastlines, and countryside. Click any photo to open its original source page in a new tab.

## View online

- [Scroll Through Japan on Netlify](https://affectionate-noether-8b8085.netlify.app/)
- [Unsplash](https://unsplash.com/) is an optional photo source. Each Unsplash preview links to the original photo and credits the photographer.

## Run locally

Requires Node.js 22 or newer and npm.

```sh
npm ci
npm start
```

Open [the local gallery](http://127.0.0.1:4173/). Press **Ctrl+C** in the terminal to stop the server. Each browser refresh starts a new viewing session.

To enable Unsplash, copy `.env.example` to `.env` and set `UNSPLASH_ACCESS_KEY`. The server reads it locally. Without a key, the gallery starts with Wikimedia Commons and Openverse. Set `PORT` in `.env` if you need a different port.

## How it works

- The gallery requests up to five photos on startup and up to 30 as you approach the bottom. It skips repeat IDs during the current session and tries one more page if a batch adds nothing new.
- The server makes one Unsplash request per batch and pauses Unsplash requests briefly when it hits the rate limit. When Unsplash is unavailable, Wikimedia Commons supplies eligible images and Openverse fills the remaining slots when it can.
- The server keeps the last successful batch of URLs and metadata in `.cache/photos.json`. If every live source fails, the gallery can reopen that batch. The image files still load remotely, so this is a fallback for API failures and requires access to the image hosts.
- Photos reserve their space before loading. A preview fades in from its dominant color when the provider supplies one. A broken image is removed independently of the rest of the batch.
- The vertical title masks a Three.js flag with animated cloth shading. Reduced motion or unavailable WebGL uses the static title. Reduced motion also skips the photo fade.

## Netlify deployment

Run `npm run build` to prepare the static site in `dist/`. Netlify serves those files and runs the function in `netlify/functions/photos.js` at `/api/photos`. The hosted function uses Netlify Blobs to keep the last successful batch of URLs and metadata.

Set `UNSPLASH_ACCESS_KEY` in Netlify’s environment settings to enable Unsplash on the hosted site. Without the key, the public gallery uses Commons and Openverse.

## Read the code in this order

1. [`public/index.html`](public/index.html) defines the title, gallery, and sentinel. The sentinel is an empty element at the end of the gallery.
2. [`public/gallery.js`](public/gallery.js) fetches `/api/photos?page=1`, builds links and images, and watches the sentinel with Intersection Observer. When the sentinel is within 700 pixels of the viewport, the gallery asks for the next page.
3. [`server.js`](server.js) serves the page, calls [`photo-feed.js`](photo-feed.js) to select providers, and saves the last successful response.
4. [`photo-sources.js`](photo-sources.js) gives all three providers the same response shape. A photo has an ID, preview URL, source page, dimensions, and description. Unsplash also supplies a placeholder color.
5. [`public/flag.js`](public/flag.js) is an optional visual layer. To practice rebuilding just the gallery, leave out its script tag. The title still has a static flag from CSS.

## Technologies

| Technology | Role |
| --- | --- |
| HTML and CSS | Responsive photo layout, fixed title rail, static flag, and transitions |
| Vanilla JavaScript | Infinite scroll via Intersection Observer, photo links, and session deduplication |
| Three.js and WebGL | Shaded cloth animation behind the title lettering |
| Node.js | Loopback HTTP server, source selection, API requests, and disk cache |
| Unsplash, Wikimedia Commons, and Openverse | Remote previews and links to the original source pages |

The server binds to `127.0.0.1`. Git ignores `.env`, the metadata cache, and installed dependencies.
