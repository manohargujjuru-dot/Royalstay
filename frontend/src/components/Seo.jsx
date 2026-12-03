import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useHotel } from '../utils/hotel';
import { getCategory, inr } from '../utils/helpers';
import { POLICY_TITLES } from '../data/policies';

/** Public pages: what Google and link previews (WhatsApp, Facebook, X) show for each page. */
const PAGES = {
  '/': ['Luxury Hotel & Suites in Banjara Hills, Hyderabad', 'Book luxury rooms and suites at Royal Stay, Banjara Hills, Hyderabad. 360° room tours, spa, airport transfers, best-rate online booking and instant confirmation.'],
  '/about': ['About Us', 'The story, values and team behind Royal Stay — warm Hyderabadi hospitality with five-star comfort in Banjara Hills.'],
  '/rooms': ['Rooms & Suites — Rates and 360° Tours', 'Compare Standard, Deluxe, Premium rooms and the Royal Suite: sizes, beds, amenities, nightly rates and a 360° look inside every room.'],
  '/facilities': ['Facilities', 'Pool, spa, fitness centre, fine dining, banquet halls, free Wi-Fi and parking — everything included in your stay at Royal Stay.'],
  '/services': ['Guest Services — Spa, Airport Cab, Laundry', 'Add a spa session, airport pick-up, laundry and more to your booking at Royal Stay, Hyderabad.'],
  '/gallery': ['Photo Gallery', 'Photos and videos of Royal Stay — rooms, suites, pool, dining and events in Banjara Hills, Hyderabad.'],
  '/contact': ['Contact & Location', 'Call, email or WhatsApp Royal Stay, Banjara Hills, Hyderabad. Directions, map and reservation desk hours.'],
};

/** Pages that must never appear in search results (private, per-user or staff-only). */
const PRIVATE = /^\/(app|account|book|booking|login|register|verify|forgot-password|staff|unauthorized)(\/|$)/;

const setMeta = (attr, key, content) => {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
  el.setAttribute('content', content);
};
const setLink = (rel, href) => {
  let el = document.head.querySelector(`link[rel="${rel}"]`);
  if (!el) { el = document.createElement('link'); el.rel = rel; document.head.appendChild(el); }
  el.href = href;
};
const absolute = (src) => (!src ? '' : /^https?:/.test(src) ? src : `${window.location.origin}${src}`);

/** Keeps <title>, description, canonical, Open Graph / Twitter tags and hotel structured data in step with the page. */
export default function Seo() {
  const { pathname } = useLocation();
  const hotel = useHotel();

  useEffect(() => {
    const brand = `${hotel.name} | ${hotel.tagline}`;
    let title = brand;
    let desc = PAGES['/'][1];
    let image = absolute(hotel.photos?.[0]?.src || hotel.photos?.[0] || '/logo.png');
    const hidden = PRIVATE.test(pathname);

    const room = pathname.match(/^\/rooms\/([^/]+)$/);
    const policy = pathname.match(/^\/policies\/([^/]+)$/);
    if (PAGES[pathname]) {
      title = pathname === '/' ? `${hotel.name} | ${PAGES['/'][0]}` : `${PAGES[pathname][0]} | ${hotel.name}`;
      desc = PAGES[pathname][1];
    } else if (room) {
      const c = getCategory(room[1]);
      if (c) {
        title = `${c.name} — from ${inr(c.rate)}/night | ${hotel.name}`;
        desc = `${c.name} at ${hotel.name}, Hyderabad: ${c.size ? `${c.size} sq ft, ` : ''}${c.bed ? `${c.bed}, ` : ''}${(c.amenities || []).slice(0, 4).join(', ')}. ${(c.desc || '').slice(0, 80)}`.trim();
        image = absolute(c.images?.[0]) || image;
      }
    } else if (policy) {
      const name = POLICY_TITLES[policy[1]] || POLICY_TITLES.terms;
      title = `${name} | ${hotel.name}`;
      desc = `${name} for guests of ${hotel.name}, Banjara Hills, Hyderabad.`;
    } else if (pathname.startsWith('/app')) {
      title = `Staff Portal | ${hotel.name}`;
    } else if (/^\/(login|staff\/login)$/.test(pathname)) {
      title = `${pathname === '/login' ? 'Sign In' : 'Staff Sign In'} | ${hotel.name}`;
    } else if (pathname === '/register') {
      title = `Create Account | ${hotel.name}`;
    } else if (pathname === '/book') {
      title = `Book Your Stay | ${hotel.name}`;
    } else if (pathname === '/account') {
      title = `My Bookings | ${hotel.name}`;
    }

    const url = `${window.location.origin}${pathname === '/' ? '/' : pathname}`;
    document.title = title;
    setMeta('name', 'description', desc);
    setMeta('name', 'robots', hidden ? 'noindex, nofollow' : 'index, follow, max-image-preview:large');
    setLink('canonical', url);
    setMeta('property', 'og:type', 'website');
    setMeta('property', 'og:site_name', hotel.name);
    setMeta('property', 'og:title', title);
    setMeta('property', 'og:description', desc);
    setMeta('property', 'og:url', url);
    setMeta('property', 'og:image', image);
    setMeta('name', 'twitter:card', 'summary_large_image');
    setMeta('name', 'twitter:title', title);
    setMeta('name', 'twitter:description', desc);
    setMeta('name', 'twitter:image', image);
  }, [pathname, hotel]);

  // schema.org Hotel: lets Google show the hotel's name, address, phone and check-in times
  useEffect(() => {
    let el = document.getElementById('ld-hotel');
    if (!el) { el = document.createElement('script'); el.type = 'application/ld+json'; el.id = 'ld-hotel'; document.head.appendChild(el); }
    el.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Hotel',
      name: hotel.name,
      description: PAGES['/'][1],
      url: window.location.origin,
      logo: absolute('/logo.png'),
      image: absolute(hotel.photos?.[0]?.src || hotel.photos?.[0] || '/logo.png'),
      telephone: hotel.phone,
      email: hotel.email,
      address: { '@type': 'PostalAddress', streetAddress: hotel.address, addressLocality: 'Hyderabad', addressRegion: 'Telangana', addressCountry: 'IN' },
      checkinTime: hotel.checkInTime,
      checkoutTime: hotel.checkOutTime,
      priceRange: '₹₹₹',
      amenityFeature: (hotel.facilities || []).slice(0, 10).map((f) => ({ '@type': 'LocationFeatureSpecification', name: f.title, value: true })),
    });
  }, [hotel]);

  return null;
}
