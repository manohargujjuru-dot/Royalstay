import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { PageHead, Badge, Field, Tabs, useToast } from '../../components/ui';
import MediaField from '../../components/MediaField';
import { useStore } from '../../context/HotelStore';
import { useAuth } from '../../context/AuthContext';
import { useHotel } from '../../utils/hotel';
import { DEFAULT_POLICIES, POLICY_TITLES } from '../../data/policies';
import { textError, titleError, emailError, hotelPhoneError, clockError, gstinError, firstErrors } from '../../utils/validate';

const toForm = (h) => ({
  name: h.name, tagline: h.tagline, description: h.description || '', phone: h.phone, email: h.email, address: h.address,
  checkInTime: h.checkInTime, checkOutTime: h.checkOutTime, mapEmbed: h.mapEmbed, gstin: h.gstin || '36ABCDE1234F1Z5',
  logo: h.logo || '/logo.png', photos: h.photos,
  facilities: h.facilities.map((f) => (f.text ? `${f.title} | ${f.text}` : f.title)).join('\n'),
  policies: { ...DEFAULT_POLICIES, ...h.policies },
});

export default function SettingsAdmin() {
  const hotel = useHotel();
  const { hotel: saved, act } = useStore();
  const { user } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState('General');
  const [f, setF] = useState(() => toForm(hotel));
  const [dirty, setDirty] = useState(false);
  // pick up the server copy once it arrives, without overwriting edits in progress
  useEffect(() => { if (!dirty) setF(toForm(hotel)); }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps
  const [err, setErr] = useState({});
  const put = (patch) => { setDirty(true); setF((x) => ({ ...x, ...patch })); setErr((x) => ({ ...x, ...Object.fromEntries(Object.keys(patch).map((k) => [k, ''])) })); };
  const inv = (k) => `input ${err[k] ? 'invalid' : ''}`;
  const set = (k) => (e) => put({ [k]: e.target.value });

  const save = async () => {
    const facilityLines = f.facilities.split('\n').map((x) => x.trim()).filter(Boolean);
    const longPolicy = Object.entries(f.policies).find(([, v]) => String(v || '').length > 5000);
    const found = firstErrors({
      name: titleError(f.name, 'Hotel name', 80),
      tagline: textError(f.tagline, { max: 80, what: 'Tagline' }),
      description: textError(f.description, { max: 1000, what: 'Description' }),
      phone: hotelPhoneError(f.phone),
      email: emailError((f.email || '').trim(), true),
      address: textError(f.address, { min: 10, max: 300, what: 'Address' }),
      checkInTime: clockError(f.checkInTime),
      checkOutTime: clockError(f.checkOutTime),
      gstin: gstinError(f.gstin),
      mapEmbed: f.mapEmbed && !/^https:\/\/www\.google\.com\/maps/.test(f.mapEmbed.trim()) ? 'Use a Google Maps embed link (https://www.google.com/maps…)' : '',
      facilities: !facilityLines.length ? 'Add at least one facility'
        : facilityLines.length > 30 ? 'Up to 30 facilities'
        : facilityLines.some((l) => l.split('|')[0].trim().length < 2 || l.length > 200) ? 'Each line needs a name (2+ characters) and at most 200 characters' : '',
      policies: longPolicy ? `${POLICY_TITLES[longPolicy[0]] || 'A policy'} is too long (5,000 characters at most)` : '',
    });
    setErr(found);
    if (Object.keys(found).length) {
      // jump to the tab holding the first problem
      const first = Object.keys(found)[0];
      setTab(first === 'facilities' ? 'Photos & Facilities' : first === 'policies' ? 'Policies' : 'General');
      return toast({ type: 'warning', title: 'Check the form', message: 'Please fix the fields marked in red.' });
    }
    const body = { ...f, facilities: f.facilities.split('\n').map((s) => s.trim()).filter(Boolean) };
    if (await act('UPDATE_HOTEL', body, user.name)) { setDirty(false); toast('Settings saved — the website is updated'); }
  };

  return (
    <>
      <PageHead title="Hotel Settings" sub="Property information, photos and policies shown on the customer website.">
        <button className="btn btn-gold" onClick={save}><Save size={16} /> Save Changes</button>
      </PageHead>
      <div className="card">
        <div className="card-tabs"><Tabs tabs={['General', 'Photos & Facilities', 'Policies', 'Payments & Integrations']} value={tab} onChange={setTab} /></div>
        <div className="card-body">
          {tab === 'General' && (
            <div className="form-grid">
              <Field label="Hotel Name *" error={err.name}><input className={inv('name')} maxLength={80} value={f.name} onChange={set('name')} /></Field>
              <Field label="Tagline" error={err.tagline}><input className={inv('tagline')} maxLength={80} value={f.tagline} onChange={set('tagline')} /></Field>
              <Field label="Description" className="full" error={err.description} hint={`${(f.description || '').length}/1000`}><textarea className={`textarea ${err.description ? 'invalid' : ''}`} maxLength={1000} value={f.description} onChange={set('description')} /></Field>
              <Field label="Phone *" error={err.phone}><input className={inv('phone')} maxLength={20} inputMode="tel" placeholder="+91 98765 43210" value={f.phone} onChange={set('phone')} /></Field>
              <Field label="Email *" error={err.email}><input className={inv('email')} maxLength={120} type="email" value={f.email} onChange={set('email')} /></Field>
              <Field label="Address *" className="full" error={err.address}><input className={inv('address')} maxLength={300} value={f.address} onChange={set('address')} /></Field>
              <Field label="Check-in Time *" error={err.checkInTime}><input className={inv('checkInTime')} maxLength={8} placeholder="12:00 PM" value={f.checkInTime} onChange={set('checkInTime')} /></Field>
              <Field label="Check-out Time *" error={err.checkOutTime}><input className={inv('checkOutTime')} maxLength={8} placeholder="11:00 AM" value={f.checkOutTime} onChange={set('checkOutTime')} /></Field>
              <Field label="GSTIN" error={err.gstin}><input className={inv('gstin')} maxLength={15} placeholder="36ABCDE1234F1Z5" value={f.gstin} onChange={set('gstin')} /></Field>
              <Field label="Google Maps Embed URL" error={err.mapEmbed}><input className={inv('mapEmbed')} maxLength={600} value={f.mapEmbed} onChange={set('mapEmbed')} /></Field>
            </div>
          )}
          {tab === 'Photos & Facilities' && (
            <div className="col gap-24">
              <MediaField label="Hotel logo" hint="Shown in the navigation bar, footer and invoices" items={f.logo ? [f.logo] : []} onChange={(v) => put({ logo: v[0] || '/logo.png' })} />
              <MediaField label="Hotel photographs" hint="Used as the home page background slideshow and in the gallery. Wide landscape photos work best." multiple items={f.photos} onChange={(photos) => put({ photos })} />
              <Field label="Facilities & amenities *" error={err.facilities} hint="One per line. Optional description after a | symbol."><textarea className={`textarea ${err.facilities ? 'invalid' : ''}`} rows={10} value={f.facilities} onChange={set('facilities')} /></Field>
            </div>
          )}
          {tab === 'Policies' && (
            <div className="col gap-16">
              <div className="hint">One section per line, written as “Heading: text”.</div>
              {err.policies && <div className="err">{err.policies}</div>}
              {Object.entries(POLICY_TITLES).map(([k, title]) => (
                <Field key={k} label={title} hint={`${String(f.policies[k] || '').length}/5000`}><textarea className="textarea" rows={6} maxLength={5000} value={f.policies[k] || ''} onChange={(e) => put({ policies: { ...f.policies, [k]: e.target.value } })} /></Field>
              ))}
            </div>
          )}
          {tab === 'Payments & Integrations' && (
            <>
              <div className="notice mb-16">GST is 12% and the minimum online advance is 30%. Gateway, email, SMS and WhatsApp keys are set in <b>backend/.env</b>; until then they run in demo mode.</div>
              <div className="grid g-2">
                {[['Payment Gateway (Razorpay)', 'Cards, UPI, net-banking, refunds', 'Demo mode'], ['Google Maps', 'Location on the Contact page', 'Connected'], ['Email Service (SMTP)', 'Transactional emails', 'Demo mode'], ['SMS Gateway', 'OTP, confirmations, reminders', 'Demo mode'], ['WhatsApp Business API', 'Confirmations and updates', 'Demo mode'], ['Secure File Storage', 'KYC documents and room media', 'Connected']].map(([n, d, s]) => (
                  <div key={n} className="card card-pad row between"><div><b>{n}</b><div className="xs muted">{d}</div></div><Badge tone={s === 'Connected' ? 'b-green' : 'b-amber'}>{s}</Badge></div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
