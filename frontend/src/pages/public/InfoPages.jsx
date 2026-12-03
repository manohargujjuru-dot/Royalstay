import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MapPin, Phone, Mail, Clock, Send, X, Target, Eye, Heart, Check, MessageCircle } from 'lucide-react';
import { PageHero, SectionHead } from '../../components/public';
import { Icon, Img, Field, Pills, useToast } from '../../components/ui';
import { useStore } from '../../context/HotelStore';
import { GALLERY, IMG } from '../../data/mock';
import { useHotel, ENQUIRY_PHONE, whatsappLink } from '../../utils/hotel';
import { digits, letters, fullNameError, emailError, phoneError, firstErrors } from '../../utils/validate';
import ServiceAddButton from '../../components/ServiceAddButton';
import { DEFAULT_POLICIES, POLICY_TITLES } from '../../data/policies';
import { inr, priceFrom } from '../../utils/helpers';

export function About() {
  return (
    <>
      <PageHero title="About Royal Stay" sub="Heritage elegance. Modern luxury. Heartfelt hospitality." image={IMG.exterior} />
      <section className="section">
        <div className="container grid g-2" style={{ gap: 56, alignItems: 'center' }}>
          <div>
            <span className="eyebrow">Our Story</span>
            <h2 className="section-title">Inspired by the Grandeur of the Nizams</h2>
            <p className="muted">Founded in 2001, Royal Stay was built on a simple promise — to treat every guest like royalty. Located in the prestigious Banjara Hills, our hotel combines Hyderabadi heritage architecture with contemporary comfort.</p>
            <p className="muted mt-16">With 18 meticulously designed rooms and suites, a rooftop infinity pool, an award-winning spa and fine-dining restaurant, we offer an intimate luxury experience for leisure and business travellers alike.</p>
            <div className="grid g-3 mt-24 center">
              {[['2001', 'Established'], ['18', 'Rooms & Suites'], ['120+', 'Team Members']].map(([n, l]) => (
                <div key={l} className="card card-pad"><div className="serif gold" style={{ fontSize: 30, fontWeight: 700 }}>{n}</div><div className="muted small">{l}</div></div>
              ))}
            </div>
          </div>
          <div className="grid g-2" style={{ gap: 12 }}>
            <div style={{ borderRadius: 14, overflow: 'hidden', height: 320 }}><Img src={IMG.lobby} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
            <div style={{ borderRadius: 14, overflow: 'hidden', height: 320, marginTop: 40 }}><Img src={IMG.resortPool} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
          </div>
        </div>
      </section>
      <section className="section" style={{ background: 'var(--light-blue)' }}>
        <div className="container grid g-3">
          {[[Target, 'Our Mission', 'To deliver personalised, world-class hospitality that makes every guest feel valued and at home.'], [Eye, 'Our Vision', 'To be India\'s most loved boutique luxury hotel, known for warmth, elegance and innovation.'], [Heart, 'Our Values', 'Integrity, attention to detail, respect for every guest and a passion for service excellence.']].map(([I, t, d]) => (
            <div key={t} className="card feature"><div className="ic"><I size={26} /></div><h4>{t}</h4><p className="muted small">{d}</p></div>
          ))}
        </div>
      </section>
    </>
  );
}

export function Facilities() {
  const { facilities } = useHotel();
  return (
    <>
      <PageHero title="Facilities & Amenities" sub="Everything you need for a truly royal stay" image={IMG.poolNight} />
      <section className="section">
        <div className="container">
          <div className="grid g-4">
            {facilities.map((f) => (
              <div key={f.title} className="card feature"><div className="ic"><Icon name={f.icon} size={26} /></div><h4>{f.title}</h4><p className="muted small">{f.text}</p></div>
            ))}
          </div>
          <div className="grid g-2 mt-32" style={{ gap: 32, alignItems: 'center' }}>
            <div style={{ borderRadius: 16, overflow: 'hidden', height: 360 }}><Img src={IMG.pool} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
            <div>
              <span className="eyebrow">In-room Amenities</span>
              <h2 className="section-title">Thoughtful Touches in Every Room</h2>
              <div className="grid g-2 mt-16" style={{ gap: 10 }}>
                {['Premium bedding & pillow menu', 'High-speed Wi-Fi', '55" Smart TV', 'Mini bar & coffee maker', 'Electronic safe', 'Luxury bath amenities', 'Daily housekeeping', '24×7 in-room dining'].map((a) => (
                  <div key={a} className="row small"><Check size={16} className="gold" /> {a}</div>
                ))}
              </div>
              <Link to="/rooms" className="btn btn-primary mt-24">Explore Rooms</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

export function Services() {
  const { services } = useStore();
  return (
    <>
      <PageHero title="Additional Services" sub="Add any of these to your booking — charges are added automatically" image={IMG.spa} />
      <section className="section">
        <div className="container">
          <SectionHead eyebrow="Curated Experiences" title="Make Your Stay Unforgettable" />
          <div className="grid g-3 services-grid">
            {services.map((s) => (
              <div key={s.id} className="card room-card">
                <div className="room-img" style={{ aspectRatio: '16/9' }}>
                  <Img src={s.image} alt={s.name} />
                  <span className="tag"><span className={`badge ${s.available ? 'b-green' : 'b-gray'}`}>{s.available ? 'Available' : 'Currently unavailable'}</span></span>
                </div>
                <div className="room-body">
                  <span className="xs muted" style={{ textTransform: 'uppercase', letterSpacing: '.1em' }}>{s.category}</span>
                  <h3 style={{ fontSize: 20 }}>{s.name}</h3>
                  <p className="muted small">{s.desc}</p>
                  <div className="row between" style={{ marginTop: 'auto' }}>
                    <div className="price" style={{ fontSize: 20 }}><small>{priceFrom(s).prefix}</small>{inr(priceFrom(s).amount)} <small>{priceFrom(s).unit}</small></div>
                    {s.available && <ServiceAddButton service={s} />}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

export function Gallery() {
  const { photos } = useHotel();
  const all = [...GALLERY, ...photos.filter((p) => !GALLERY.some((g) => g.src === p)).map((src) => ({ src, cat: 'Hotel' }))];
  const cats = ['All', ...new Set(all.map((g) => g.cat))];
  const [cat, setCat] = useState('All');
  const [open, setOpen] = useState(null);
  const items = all.filter((g) => cat === 'All' || g.cat === cat);
  return (
    <>
      <PageHero title="Gallery" sub="A glimpse into the Royal Stay experience" image={IMG.resort} />
      <section className="section">
        <div className="container">
          <div className="center mb-24"><Pills options={cats} value={cat} onChange={setCat} /></div>
          <div className="gallery-grid">
            {items.map((g, i) => (
              <div key={i} className={`gi ${cat === 'All' ? g.cls || '' : ''}`} onClick={() => setOpen(g.src)}><Img src={g.src} alt={g.cat} /></div>
            ))}
          </div>
        </div>
      </section>
      {open && (
        <div className="lightbox" onClick={() => setOpen(null)}>
          <button style={{ position: 'absolute', top: 20, right: 24, color: '#fff' }}><X size={30} /></button>
          <img src={open.replace('w=1200', 'w=1800')} alt="" />
        </div>
      )}
    </>
  );
}

export function Contact() {
  const toast = useToast();
  const { act } = useStore();
  const [sending, setSending] = useState(false);
  const HOTEL = useHotel();
  const [f, setF] = useState({ name: '', email: '', phone: '', subject: 'Room Enquiry', message: '' });
  const [errs, setErrs] = useState({});
  const clean = { name: letters, phone: (v) => digits(v, 10) };
  const set = (k) => (e) => { setF({ ...f, [k]: clean[k] ? clean[k](e.target.value) : e.target.value }); setErrs({ ...errs, [k]: '' }); };
  const [lastChat, setLastChat] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    const er = firstErrors({
      name: fullNameError(f.name),
      email: emailError(f.email.trim(), true),
      phone: phoneError(f.phone),
      message: f.message.trim().length < 10 ? 'Please write at least 10 characters' : '',
    });
    setErrs(er);
    if (Object.keys(er).length) return;
    const chat = whatsappLink([
      '*Royal Stay - New Enquiry*',
      `Subject: ${f.subject}`,
      `Name: ${f.name.trim()}`,
      `Mobile: ${f.phone}`,
      `Email: ${f.email.trim()}`,
      '',
      'Message:',
      f.message.trim(),
    ].join(String.fromCharCode(10)));
    // opened straight from the click, otherwise the browser blocks it
    window.open(chat, '_blank', 'noopener');
    setLastChat(chat);
    setSending(true);
    const sent = await act('CONTACT', f);
    setSending(false);
    if (!sent) return;
    toast('Thank you! Our team will contact you within 24 hours.');
    setF({ name: '', email: '', phone: '', subject: 'Room Enquiry', message: '' });
  };
  return (
    <>
      <PageHero title="Contact Us" sub="We'd love to hear from you" image={IMG.lobby} />
      <section className="section">
        <div className="container split-r">
          <div className="col gap-16">
            {[[MapPin, 'Address', HOTEL.address], [Phone, 'Phone', HOTEL.phone], [MessageCircle, 'WhatsApp Enquiries', <a key="wa" href={whatsappLink()} target="_blank" rel="noreferrer">+91 {ENQUIRY_PHONE.slice(0, 5)} {ENQUIRY_PHONE.slice(5)}</a>], [Mail, 'Email', HOTEL.email], [Clock, 'Check-in / Check-out', `${HOTEL.checkInTime} / ${HOTEL.checkOutTime}`]].map(([I, t, v]) => (
              <div key={t} className="card card-pad row" style={{ alignItems: 'flex-start' }}>
                <span className="si si-gold" style={{ width: 46, height: 46, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><I size={20} /></span>
                <div><b className="navy">{t}</b><div className="muted small">{v}</div></div>
              </div>
            ))}
          </div>
          <form className="card card-pad" onSubmit={submit} noValidate>
            <h3 className="serif" style={{ fontSize: 24 }}>Send us a message</h3>
            <p className="muted small mb-16">For reservations, events or general enquiries.</p>
            <div className="form-grid">
              <Field label="Full Name *" error={errs.name}><input className={`input ${errs.name ? 'invalid' : ''}`} value={f.name} onChange={set('name')} /></Field>
              <Field label="Email *" error={errs.email}><input className={`input ${errs.email ? 'invalid' : ''}`} value={f.email} onChange={set('email')} /></Field>
              <Field label="Mobile *" error={errs.phone}><input className={`input ${errs.phone ? 'invalid' : ''}`} value={f.phone} onChange={set('phone')} maxLength={10} /></Field>
              <Field label="Subject"><select className="select" value={f.subject} onChange={set('subject')}>{['Room Enquiry', 'Event / Banquet', 'Feedback', 'Other'].map((s) => <option key={s}>{s}</option>)}</select></Field>
              <Field label="Message *" error={errs.message} className="full"><textarea className={`textarea ${errs.message ? 'invalid' : ''}`} value={f.message} onChange={set('message')} /></Field>
            </div>
            <button className="btn btn-primary mt-16" disabled={sending}><Send size={16} /> {sending ? 'Sending…' : 'Send Enquiry'}</button>
            {lastChat && (
              <div className="notice gold mt-16 small">
                <MessageCircle size={16} /> Press <b>send</b> in WhatsApp to reach us at once.
                {' '}<a className="bold" href={lastChat} target="_blank" rel="noreferrer">Open WhatsApp again</a>
              </div>
            )}
          </form>
        </div>
        <div className="container mt-32" id="location">
          <div className="row between wrap mb-16"><h2 className="serif" style={{ fontSize: 24 }}>Find us</h2><a className="btn btn-outline btn-sm" href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(HOTEL.address)}`} target="_blank" rel="noreferrer"><MapPin size={14} /> Get directions</a></div>
          <div className="card" style={{ overflow: 'hidden' }}>
            <iframe title="Royal Stay location" src={HOTEL.mapEmbed} width="100%" height="380" style={{ border: 0, display: 'block' }} loading="lazy" />
          </div>
        </div>
      </section>
    </>
  );
}

export function Policy() {
  const { type } = useParams();
  const hotel = useHotel();
  const key = POLICY_TITLES[type] ? type : 'terms';
  const sections = String(hotel.policies[key] || DEFAULT_POLICIES[key]).split('\n').map((s) => s.trim()).filter(Boolean).map((line) => {
    const at = line.indexOf(': ');
    return at > 0 && at < 60 ? [line.slice(0, at), line.slice(at + 2)] : [null, line];
  });
  return (
    <>
      <PageHero title={POLICY_TITLES[key]} image={IMG.exterior} />
      <section className="section">
        <div className="container" style={{ maxWidth: 860 }}>
          <div className="pills mb-24">{Object.entries(POLICY_TITLES).map(([k, title]) => <Link key={k} to={`/policies/${k}`} className={`pill ${key === k ? 'active' : ''}`}>{title}</Link>)}</div>
          <div className="card card-pad">
            {sections.map(([h, t], i) => (
              <div key={i} className="policy-item">{h && <h3>{i + 1}. {h}</h3>}<p className="muted">{t}</p></div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
