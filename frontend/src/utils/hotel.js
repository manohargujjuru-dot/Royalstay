import { useMemo } from 'react';
import { useStore } from '../context/storeContext';
import { FACILITIES, HOTEL, IMG } from '../data/mock';
import { API_MODE, api } from '../api/client';

/** Hotel profile as saved in Admin → Hotel Settings, falling back to the built-in defaults. */
export function useHotel() {
  const { hotel } = useStore();
  return useMemo(() => {
    const h = { ...HOTEL, ...Object.fromEntries(Object.entries(hotel || {}).filter(([, v]) => v !== '' && v != null)) };
    return {
      ...h,
      photos: h.photos?.length ? h.photos : IMG.heroSlides,
      facilities: h.facilities?.length ? h.facilities.map(toFacility) : FACILITIES,
      policies: h.policies || {},
    };
  }, [hotel]);
}

/** A facility is stored as "Title" or "Title | Short description". */
function toFacility(entry) {
  const [title, text] = String(entry).split('|').map((s) => s.trim());
  const known = FACILITIES.find((f) => f.title.toLowerCase() === title.toLowerCase());
  return { icon: known?.icon || 'Sparkles', title, text: text || known?.text || '' };
}

/** Upload a website photo / video and return its URL. Offline demo mode keeps a resized copy in the browser. */
export async function uploadMedia(file) {
  if (API_MODE) return (await api.upload('/media', file)).url;
  if (!file.type.startsWith('image/')) throw new Error('Videos can be uploaded when the backend is running.');
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / img.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.75);
}

/** Business WhatsApp number that receives website enquiries (also ENQUIRY_WHATSAPP on the server). */
export const ENQUIRY_PHONE = '9182835717';
export const whatsappLink = (message) => `https://wa.me/91${ENQUIRY_PHONE}${message ? `?text=${encodeURIComponent(message)}` : ''}`;
