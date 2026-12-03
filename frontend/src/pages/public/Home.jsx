import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useHotel } from '../../utils/hotel';
import ServiceAddButton from '../../components/ServiceAddButton';
import { useOffers } from '../../utils/promo';
import { ArrowRight, Award, ShieldCheck, Clock, Rotate3d, Quote } from 'lucide-react';
import { HeroSearch, RoomCard, SectionHead } from '../../components/public';
import { Icon, Img, Stars } from '../../components/ui';
import { useStore } from '../../context/HotelStore';
import { IMG, REVIEWS } from '../../data/mock';
import { inr, priceFrom } from '../../utils/helpers';
import { CountUp, Marquee, OfferSlider, PopAd, PromoVideo, Reveal } from '../../components/home';

/** Full-bleed hotel photographs behind the headline, cross-fading with a slow zoom. */
function HeroSlides({ photos }) {
  const [at, setAt] = useState(0);
  const active = at % photos.length;
  // download a photo only when it is about to be shown, and a smaller copy on phones
  const [seen, setSeen] = useState(() => new Set([0]));
  useEffect(() => {
    const t = setTimeout(() => setSeen((s) => (s.has((active + 1) % photos.length) && s.has(active) ? s : new Set([...s, active, (active + 1) % photos.length]))), 1500);
    return () => clearTimeout(t);
  }, [active, photos.length]);
  const fit = (p) => (window.innerWidth <= 760 && /^\/images\/[^/]+\.jpg$/.test(p) ? p.replace('/images/', '/images/small/') : p);
  useEffect(() => {
    if (photos.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const t = setTimeout(() => setAt(active + 1), 6000);
    return () => clearTimeout(t);
  }, [active, photos.length]);
  return (
    <>
      <div className="hero-slides" aria-hidden="true">
        {photos.map((p, i) => <div key={p} className={`hero-slide ${i === active ? 'on' : ''}`} style={seen.has(i) || i === active ? { backgroundImage: `url("${fit(p)}")` } : undefined} />)}
      </div>
    </>
  );
}

export default function Home() {
  const { photos, facilities } = useHotel();
  const offers = useOffers();
  const offer = offers.find((o) => !o.category) || offers[0];
  const { categories, services } = useStore();
  return (
    <div className="home">
      {/* ---------- Hero: full-bleed palace photo, royal headline, booking search bar ---------- */}
      <section className="hero hero-royal">
        <HeroSlides photos={photos} />
        <div className="container hero-inner">
          <div className="hero-copy">
            <h1><span className="hero-blue">Live Like</span> <span className="gold-text">Royalty,</span><br /><span className="hero-blue">Stay in</span> <span className="gold-text">Splendour</span></h1>
            <p className="hero-tag">Where Timeless Grandeur Awaits…</p>
            <p className="hero-sub">Palatial suites, regal service and golden evenings in the heart of Hyderabad — every moment crafted for kings and queens.</p>
            <Link to="/rooms" className="btn btn-gold btn-lg nav-book">Explore Rooms <ArrowRight size={18} /></Link>
          </div>
          <HeroSearch />
        </div>
      </section>

      <Marquee items={facilities} />

      {offers.length > 0 && (
        <section className="section-sm">
          <div className="container">
            <SectionHead eyebrow="Offers & Coupons" title="Save on Your Royal Stay" text="Copy a code and apply it on the Review step of your booking." />
            <Reveal><OfferSlider offers={offers} categories={categories} /></Reveal>
          </div>
        </section>
      )}

      {/* About teaser */}
      <section className="section">
        <div className="container grid g-2" style={{ alignItems: 'center', gap: 56 }}>
          <Reveal from="left"><div style={{ position: 'relative' }}>
            <div style={{ borderRadius: 18, overflow: 'hidden', aspectRatio: '4/3' }}><Img src={IMG.lobby} alt="Royal Stay lobby" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
            <div className="card card-pad" style={{ position: 'absolute', bottom: -28, right: -10, background: 'var(--navy)', color: '#fff', border: 'none', maxWidth: 220 }}>
              <div className="serif gold" style={{ fontSize: 40, fontWeight: 700, lineHeight: 1 }}>25+</div>
              <div className="small">Years of royal hospitality</div>
            </div>
          </div></Reveal>
          <Reveal from="right">
            <span className="eyebrow">About Royal Stay</span>
            <h2 className="section-title">A Palace of Comfort in the City of Nizams</h2>
            <p className="muted">Royal Stay blends heritage-inspired elegance with modern luxury. From our serene Standard Rooms to the opulent Royal Suite, every space is crafted to make you feel like royalty.</p>
            <div className="grid g-2 mt-24" style={{ gap: 16 }}>
              {[[Award, 'Award-winning service'], [ShieldCheck, 'Secure online booking'], [Rotate3d, '360° room previews'], [Clock, '24×7 concierge desk']].map(([I, t]) => (
                <div key={t} className="row"><span className="feature" style={{ padding: 0 }}><span className="ic" style={{ width: 42, height: 42, margin: 0 }}><I size={19} /></span></span><b className="small">{t}</b></div>
              ))}
            </div>
            <Link to="/about" className="btn btn-outline mt-24">Discover Our Story <ArrowRight size={16} /></Link>
          </Reveal>
        </div>
      </section>

      {/* Rooms */}
      <section className="section" style={{ background: 'var(--light-blue)' }}>
        <div className="container">
          <SectionHead eyebrow="Rooms & Suites" title="Choose Your Royal Retreat" text="Four thoughtfully designed categories — each with a 360° virtual tour so you know exactly what to expect." />
          <div className="grid rooms-grid">{categories.filter((c) => c.status !== 'Inactive').slice(0, 4).map((c, i) => <Reveal key={c.id} delay={i * 110}><RoomCard cat={c} /></Reveal>)}</div>
          <div className="center mt-32"><Link to="/rooms" className="btn btn-primary">View All Rooms <ArrowRight size={16} /></Link></div>
        </div>
      </section>

      {/* Facilities */}
      <section className="section">
        <div className="container">
          <SectionHead eyebrow="Facilities" title="Amenities Worthy of a King" />
          <div className="grid g-4">
            {facilities.map((f, i) => (
              <Reveal key={f.title} delay={(i % 4) * 110}>
                <div className="card feature">
                  <div className="ic"><Icon name={f.icon} size={26} /></div>
                  <h4>{f.title}</h4>
                  <p className="muted small">{f.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Promo film */}
      <section className="section">
        <div className="container">
          <SectionHead eyebrow="Watch" title="Experience Royal Stay" text="A short look at what is waiting for you." />
          <Reveal><PromoVideo /></Reveal>
          <div className="center mt-32"><Link to="/book" className="btn btn-gold btn-lg">Book Your Stay <ArrowRight size={18} /></Link></div>
        </div>
      </section>

      {/* Stats */}
      <section className="stat-strip section-sm">
        <div className="container grid g-4 center">
          {[['18', 'Luxury Rooms & Suites'], ['12K+', 'Happy Guests'], ['4.8★', 'Average Guest Rating'], ['24×7', 'Concierge & Room Service']].map(([n, l]) => (
            <div key={l}><div className="num"><CountUp value={n} /></div><div style={{ color: '#cbd5e1' }}>{l}</div></div>
          ))}
        </div>
      </section>

      {/* Services */}
      <section className="section">
        <div className="container">
          <SectionHead eyebrow="Add-on Services" title="Curate Your Perfect Stay" text="Add any of these while booking — the cost is added to your booking automatically." />
          <div className="grid g-3 services-grid">
            {services.filter((s) => s.available).slice(0, 6).map((s, i) => (
              <Reveal key={s.id} delay={(i % 3) * 120}><div className="card room-card">
                <div className="room-img" style={{ aspectRatio: '16/9' }}><Img src={s.image} alt={s.name} /></div>
                <div className="room-body">
                  <h3 style={{ fontSize: 19 }}>{s.name}</h3>
                  <p className="muted small">{s.desc}</p>
                  <div className="row between wrap" style={{ marginTop: 'auto' }}>
                    <div className="price" style={{ fontSize: 20 }}><small>{priceFrom(s).prefix}</small>{inr(priceFrom(s).amount)} <small>{priceFrom(s).unit}</small></div>
                    <ServiceAddButton service={s} />
                  </div>
                </div>
              </div></Reveal>
            ))}
          </div>
          <div className="center mt-32"><Link to="/services" className="btn btn-outline">All Services</Link></div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="section" style={{ background: '#fff', borderTop: '1px solid var(--border)' }}>
        <div className="container">
          <SectionHead eyebrow="Testimonials" title="What Our Guests Say" />
          <div className="grid g-3">
            {REVIEWS.map((r, i) => (
              <Reveal key={r.name} from={['left', 'up', 'right'][i % 3]}><div className="card testimonial">
                <Quote size={30} className="gold" />
                <p className="mt-16" style={{ fontStyle: 'italic' }}>"{r.text}"</p>
                <div className="row between mt-24">
                  <div><b className="navy">{r.name}</b><div className="muted xs">{r.city}</div></div>
                  <Stars n={r.rating} />
                </div>
              </div></Reveal>
            ))}
          </div>
        </div>
      </section>

      {offer && (
      <section className="section-sm">
        <div className="container">
          <div className="cta-band">
            <div>
              <span className="eyebrow" style={{ color: 'var(--gold)' }}>Limited Offer</span>
              <h2 className="mt-8">{offer.label}</h2>
              <p style={{ color: '#cbd5e1' }}>Use code <b className="gold">{offer.code}</b> at checkout. Instant confirmation with a unique Booking ID.</p>
            </div>
            <Link to="/book" className="btn btn-gold btn-lg" style={{ position: 'relative', zIndex: 1 }}>Book Now <ArrowRight size={18} /></Link>
          </div>
        </div>
      </section>
      )}

      <PopAd offer={offer} image={IMG.lobby} />
    </div>
  );
}
