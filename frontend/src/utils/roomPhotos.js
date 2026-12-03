import { CATEGORIES, SERVICES, IMG } from '../data/mock';

/**
 * Room photos with a built-in fallback.
 * - Photos an admin uploads replace the built-in ones for that category (the first one becomes the card photo).
 * - When every uploaded photo is deleted, the category's original built-in photos come back in their place.
 * `uploads` holds only the admin's own photos (what the editor shows); `images` is what the website displays.
 */
const DEFAULTS = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.images]));
const BUILT_IN = new Set(CATEGORIES.flatMap((c) => c.images));

export const defaultPhotos = (id) => DEFAULTS[id] || DEFAULTS.standard || CATEGORIES[0].images;

export function withPhotos(cat) {
  const uploads = (cat.uploads ?? cat.images ?? []).filter((src) => src && !BUILT_IN.has(src));
  return { ...cat, uploads, images: uploads.length ? uploads : defaultPhotos(cat.id) };
}

/* Add-on services work the same way with their single photo: `upload` is the admin's own photo,
   `image` is what the website shows (the upload, otherwise the service's original photo). */
const SERVICE_DEFAULTS = Object.fromEntries(SERVICES.map((s) => [s.id, s.image]));
const SERVICE_BUILT_IN = new Set([...SERVICES.map((s) => s.image), ...Object.values(IMG).flat()]);

export const defaultServicePhoto = (id) => SERVICE_DEFAULTS[id] || IMG.spa;

export function withServicePhoto(s) {
  const own = s.upload ?? s.image;
  const upload = own && !SERVICE_BUILT_IN.has(own) ? own : '';
  return { ...s, upload, image: upload || defaultServicePhoto(s.id) };
}
