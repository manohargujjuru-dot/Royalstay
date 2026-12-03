import { useEffect, useState } from 'react';
import { Plus, Pencil, Check, X, Send, Mail, MessageSquare, MessageCircle } from 'lucide-react';
import { PageHead, Badge, Modal, Field, Img, Toggle, Tabs, useToast, usePaged, exportCSV } from '../../components/ui';
import SuggestInput from '../../components/SuggestInput';
import { useStore } from '../../context/HotelStore';
import { API_MODE, api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import MediaField from '../../components/MediaField';
import { ROLES, IMG } from '../../data/mock';
import { PERMISSIONS } from '../../auth/rbac';
import { inr, initials, fmtDateTime, TODAY } from '../../utils/helpers';
import { defaultServicePhoto } from '../../utils/roomPhotos';
import { QTY_RULES, ruleOf } from '../../utils/serviceRules';
import { wholeNumber, rangeError, textError, titleError, fullNameError, emailError, optionalPhoneError, digits, letters, firstErrors } from '../../utils/validate';

/* ======================= Services catalogue ======================= */
export function ServicesAdmin() {
  const { services, serviceRequests, act } = useStore();
  const { user } = useAuth();
  const toast = useToast();
  const [edit, setEditRaw] = useState(null);
  const [err, setErr] = useState({});
  const setEdit = (v) => { setEditRaw(v); setErr({}); };
  const setS = (k, v) => { setEditRaw((e) => ({ ...e, [k]: v })); setErr((x) => ({ ...x, [k]: '' })); };
  const save = () => {
    // rate list lines: "Label | price" and optionally "| per km"
    const lines = (edit.rates ?? '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => l.split('|').map((x) => x.trim()));
    const badLine = lines.findIndex(([label, price]) => !label || label.length < 2 || label.length > 120 || !/^\d{1,6}$/.test(price || '') || Number(price) < 1);
    const twin = services.find((x) => x.id !== edit.id && x.name.trim().toLowerCase() === edit.name.trim().toLowerCase());
    const found = firstErrors({
      name: titleError(edit.name, 'Service name', 80) || (twin ? `"${twin.name}" already exists` : ''),
      desc: textError(edit.desc, { max: 500, what: 'Description' }),
      price: rangeError(edit.price, 1, 500000, 'Price'),
      rates: badLine >= 0 ? `Line ${badLine + 1} must be: Name | price in whole rupees (add "| per km" for distance)` : lines.length > 30 ? 'Up to 30 rate lines' : '',
    });
    setErr(found);
    if (Object.keys(found).length) return toast({ type: 'warning', title: 'Check the form', message: 'Please fix the fields marked in red.' });
    const options = lines.map(([label, price, kind]) => ({ label, price: Math.round(Number(price)), ...(/km/i.test(kind || '') && { perKm: true }) }));
    const { rates, ...rest } = edit;
    act('UPSERT_SERVICE', { ...rest, options, id: edit.id || edit.name.toLowerCase().replace(/\W+/g, '-'), price: Number(edit.price), image: edit.upload || defaultServicePhoto(edit.id || edit.name.toLowerCase().replace(/\W+/g, '-')) }, user.name);
    toast(`${edit.name} saved`);
    setEdit(null);
  };
  return (
    <>
      <PageHead title="Services Catalogue" sub="Add-on services customers can select while booking. Pricing & availability update the website instantly.">
        <button className="btn btn-gold" onClick={() => setEdit({ id: '', name: '', desc: '', price: '', unit: 'per person', category: 'Wellness', available: true, image: '', qtyRule: 'items' })}><Plus size={16} /> Add Service</button>
      </PageHead>
      <div className="card">
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Service</th><th>Category</th><th>Price</th><th>Requests</th><th>Revenue</th><th>Available</th><th className="right">Actions</th></tr></thead>
            <tbody>
              {services.map((s) => {
                const reqs = serviceRequests.filter((r) => r.serviceId === s.id);
                return (
                  <tr key={s.id}>
                    <td><div className="row"><div style={{ width: 52, height: 40, borderRadius: 6, overflow: 'hidden', flexShrink: 0 }}><Img src={s.image} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div><div><b>{s.name}</b><div className="xs muted" style={{ maxWidth: 320 }}>{s.desc}</div></div></div></td>
                    <td><Badge tone="b-blue" plain>{s.category}</Badge></td>
                    <td><b>{inr(s.price)}</b><div className="xs muted">{s.options?.length ? `${s.options.length} rates` : s.unit}</div><div className="xs gold bold">{QTY_RULES[ruleOf(s)].label}</div></td>
                    <td>{reqs.length}</td>
                    <td>{inr(reqs.reduce((a, r) => a + r.charge, 0))}</td>
                    <td><Toggle on={s.available} onClick={() => { act('UPSERT_SERVICE', { ...s, available: !s.available }, user.name); toast(`${s.name} ${s.available ? 'disabled' : 'enabled'}`); }} /></td>
                    <td className="right"><button className="btn btn-light btn-sm" onClick={() => setEdit({ ...s, rates: (s.options || []).map((o) => `${o.label} | ${o.price}${o.perKm ? ' | per km' : ''}`).join('\n') })}><Pencil size={14} /> Edit</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit Service' : 'New Service'} footer={<><button className="btn btn-light" onClick={() => setEdit(null)}>Cancel</button><button className="btn btn-primary" onClick={save}>Save</button></>}>
        {edit && (
          <div className="form-grid">
            <Field label="Service Name *" className="full" error={err.name}><input className={`input ${err.name ? 'invalid' : ''}`} maxLength={80} value={edit.name} onChange={(e) => setS('name', e.target.value)} /></Field>
            <Field label="Description" className="full" error={err.desc} hint={`${(edit.desc || '').length}/500`}><textarea className={`textarea ${err.desc ? 'invalid' : ''}`} maxLength={500} value={edit.desc} onChange={(e) => setS('desc', e.target.value)} /></Field>
            <Field label="Price (₹) *" error={err.price}><input className={`input ${err.price ? 'invalid' : ''}`} inputMode="numeric" value={edit.price} onChange={(e) => setS('price', wholeNumber(e.target.value, 6))} /></Field>
            <Field label="Pricing Unit"><select className="select" value={edit.unit} onChange={(e) => setEdit({ ...edit, unit: e.target.value })}>{['per person', 'per trip', 'per day', 'per night', 'per bag', 'per couple', 'per person / day'].map((u) => <option key={u}>{u}</option>)}</select></Field>
            <Field label="How guests choose" className="full" hint={QTY_RULES[ruleOf(edit)].help}><select className="select" value={ruleOf(edit)} onChange={(e) => setEdit({ ...edit, qtyRule: e.target.value })}>{Object.entries(QTY_RULES).map(([k, r]) => <option key={k} value={k}>{r.label}</option>)}</select></Field>
            <Field label="Category"><select className="select" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>{['Wellness', 'Transport', 'Experiences', 'Dining', 'Housekeeping', 'Room'].map((u) => <option key={u}>{u}</option>)}</select></Field>
            <Field label="Rate list (optional)" error={err.rates} hint="One per line: Name | price. Add | per km for distance fares. Leave empty for a single price." className="full"><textarea className={`textarea ${err.rates ? 'invalid' : ''}`} rows={7} value={edit.rates ?? ''} onChange={(e) => setS('rates', e.target.value)} placeholder={'Up to 10 km | 280\nOther distance | 25 | per km'} /></Field>
            <Field label="Availability"><label className="check mt-8"><input type="checkbox" checked={edit.available} onChange={(e) => setEdit({ ...edit, available: e.target.checked })} /> Available for booking</label></Field>
            <div className="full"><MediaField label="Service image" items={edit.upload ? [edit.upload] : []} onChange={(v) => setEdit({ ...edit, upload: v[0] || '' })}
              hint={edit.upload ? 'Your photo is shown on the website. Delete it to bring back the original photo.' : 'Showing the original photo. Upload your own to replace it.'} /></div>
          </div>
        )}
      </Modal>
    </>
  );
}

/* ======================= Users & Roles (RBAC) ======================= */
export function UsersAdmin() {
  const { users, act } = useStore();
  const { user } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState('users');
  const [edit, setEditRaw] = useState(null);
  const [err, setErr] = useState({});
  const setEdit = (v) => { setEditRaw(v); setErr({}); };
  const setU = (k, v) => { setEditRaw((e) => ({ ...e, [k]: v })); setErr((x) => ({ ...x, [k]: '' })); };
  const [q, setQ] = useState('');
  const [role, setRole] = useState('All');
  const list = users.filter((u) => (role === 'All' || u.role === role) && (u.name + u.email).toLowerCase().includes(q.toLowerCase()));
  const save = () => {
    const email = edit.email.trim().toLowerCase();
    const found = firstErrors({
      name: fullNameError(edit.name),
      email: emailError(email, true) || (users.some((u) => u.id !== edit.id && u.email.toLowerCase() === email) ? 'Another account already uses this email' : ''),
      phone: optionalPhoneError(edit.phone),
      role: edit.role ? '' : 'Choose a role',
    });
    setErr(found);
    if (Object.keys(found).length) return toast({ type: 'warning', title: 'Check the form', message: 'Please fix the fields marked in red.' });
    act('UPSERT_USER', { ...edit, id: edit.id || 'u' + Date.now(), lastLogin: edit.lastLogin || '—' }, user.name);
    toast(edit.id ? 'User updated' : `Invitation sent to ${edit.email}`);
    setEdit(null);
  };
  const staffRoles = Object.keys(ROLES).filter((r) => r !== 'customer');
  return (
    <>
      <PageHead title="Users & Roles" sub="Create staff accounts and control exactly which modules each role can access.">
        <button className="btn btn-gold" onClick={() => setEdit({ id: '', name: '', email: '', phone: '', role: 'receptionist', status: 'Active' })}><Plus size={16} /> Add User</button>
      </PageHead>
      <div className="grid g-4 mb-24">
        {staffRoles.slice(0, 4).map((r) => (
          <div key={r} className="card card-pad"><div className="muted small">{ROLES[r]}</div><div className="val navy bold" style={{ fontSize: 24 }}>{users.filter((u) => u.role === r).length}</div></div>
        ))}
      </div>
      <div className="card">
        <div style={{ padding: '0 18px' }}><Tabs tabs={[{ value: 'users', label: 'Staff Users' }, { value: 'matrix', label: 'Role Permission Matrix' }]} value={tab} onChange={setTab} /></div>
        {tab === 'users' ? (
          <>
            <div className="card-head" style={{ borderTop: 'none' }}>
              <SuggestInput style={{ width: 280 }} placeholder="Search name or email" value={q} onChange={setQ}
                items={users.flatMap((u) => [{ text: u.name, hint: ROLES[u.role] }, { text: u.email, hint: u.name }])} />
              <select className="select" style={{ width: 220 }} value={role} onChange={(e) => setRole(e.target.value)}><option value="All">All roles</option>{staffRoles.map((r) => <option key={r} value={r}>{ROLES[r]}</option>)}</select>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>User</th><th>Role</th><th>Phone</th><th>Last Login</th><th>Status</th><th className="right">Actions</th></tr></thead>
                <tbody>
                  {list.map((u) => (
                    <tr key={u.id}>
                      <td><div className="row"><div className="avatar sm navy">{initials(u.name)}</div><div><b>{u.name}</b><div className="xs muted">{u.email}</div></div></div></td>
                      <td><Badge tone={u.role === 'super_admin' ? 'b-navy' : 'b-gold'} plain>{ROLES[u.role]}</Badge></td>
                      <td>{u.phone}</td>
                      <td className="small muted">{u.lastLogin}</td>
                      <td><Toggle on={u.status === 'Active'} onClick={() => { if (u.id === user.id) return toast('You cannot deactivate yourself', 'error'); act('UPSERT_USER', { ...u, status: u.status === 'Active' ? 'Inactive' : 'Active' }, user.name); }} /></td>
                      <td className="right"><button className="btn btn-light btn-sm" onClick={() => setEdit({ ...u })}><Pencil size={14} /> Edit</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="table-wrap">
            <table className="table perm-table">
              <thead><tr><th>Permission</th>{Object.keys(ROLES).map((r) => <th key={r} style={{ whiteSpace: 'normal', minWidth: 90 }}>{ROLES[r]}</th>)}</tr></thead>
              <tbody>
                {PERMISSIONS.map((p) => (
                  <tr key={p.perm}><td className="bold small">{p.perm}</td>{Object.keys(ROLES).map((r) => <td key={r}>{p.roles.includes(r) ? <Check size={18} className="dot-ok" /> : <X size={16} className="dot-no" />}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit User' : 'Invite Staff User'} footer={<><button className="btn btn-light" onClick={() => setEdit(null)}>Cancel</button><button className="btn btn-primary" onClick={save}>{edit?.id ? 'Save' : 'Send Invite'}</button></>}>
        {edit && (
          <div className="form-grid">
            <Field label="Full Name *" className="full" error={err.name}><input className={`input ${err.name ? 'invalid' : ''}`} value={edit.name} onChange={(e) => setU('name', letters(e.target.value))} /></Field>
            <Field label="Email *" error={err.email}><input className={`input ${err.email ? 'invalid' : ''}`} type="email" inputMode="email" maxLength={120} value={edit.email} onChange={(e) => setU('email', e.target.value.trim())} /></Field>
            <Field label="Mobile" error={err.phone} hint="Optional · 10 digits"><input className={`input ${err.phone ? 'invalid' : ''}`} inputMode="numeric" value={edit.phone} onChange={(e) => setU('phone', digits(e.target.value, 10))} /></Field>
            <Field label="Role *" error={err.role}><select className="select" value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value })}>{staffRoles.map((r) => <option key={r} value={r}>{ROLES[r]}</option>)}</select></Field>
            <Field label="Status"><select className="select" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}><option>Active</option><option>Inactive</option></select></Field>
            <div className="notice full xs">This user will only see: <b>&nbsp;{PERMISSIONS.filter((p) => p.roles.includes(edit.role)).map((p) => p.perm).join(', ')}</b></div>
          </div>
        )}
      </Modal>
    </>
  );
}

/* ======================= Notifications ======================= */
export function NotificationsAdmin() {
  const { templates, notifLog, enquiries = [], act } = useStore();
  const toast = useToast();
  const [tab, setTab] = useState('templates');
  const [compose, setCompose] = useState(false);
  const [logRows, logPager] = usePaged(notifLog);
  const [enqRows, enqPager] = usePaged(enquiries, 10);
  const [live, setLive] = useState(null);
  useEffect(() => { if (API_MODE) api.get('/messaging').then(setLive).catch(() => {}); }, []);
  const off = live ? [['email', 'Email'], ['sms', 'SMS'], ['whatsapp', 'WhatsApp']].filter(([k]) => !live[k]).map(([, n]) => n) : [];
  const [m, setM] = useState({ to: 'All in-house guests', channel: 'WhatsApp', msg: '' });
  const [mErr, setMErr] = useState('');
  const { refresh } = useStore();
  // tell the truth about who got it: nobody, when no guest matches (e.g. nobody is in-house today)
  const sendUpdate = async () => {
    if (!API_MODE) { act('SEND_NOTIF', { to: m.to, event: 'Hotel Update', channel: m.channel, msg: m.msg }); toast('Update sent'); setCompose(false); setM({ ...m, msg: '' }); return; }
    try {
      const { sent } = await api.post('/notifications/broadcast', { to: m.to, channel: m.channel, msg: m.msg });
      if (!sent) { toast(`Nobody to send to: there are no ${m.to.toLowerCase().replace('all ', '')} right now.`, 'error'); return; }
      toast(`Update sent to ${sent} ${m.to === 'All staff' ? 'staff member' : 'guest'}${sent === 1 ? '' : 's'} by ${m.channel}${off.includes(m.channel) ? ' (demo — channel not connected)' : ''}`);
      setCompose(false); setM({ ...m, msg: '' }); refresh?.();
    } catch (e) { toast(e.message, 'error'); }
  };
  return (
    <>
      <PageHead title="Notification Management" sub="Automated Email, SMS & WhatsApp notifications to customers and staff.">
        <button className="btn btn-gold" onClick={() => setCompose(true)}><Send size={16} /> Send Hotel Update</button>
      </PageHead>
      {off.length > 0 && (
        <div className="notice gold mb-24"><b>{off.join(', ')} not connected:</b> messages are recorded as “Demo” and are not sent. Close the app, double-click <b>setup-email-sms.bat</b> in the project folder, then restart the backend.</div>
      )}
      <div className="grid g-3 mb-24">
        {[['Email', Mail, 'navy'], ['SMS', MessageSquare, 'gold'], ['WhatsApp', MessageCircle, 'green']].map(([c, I, t]) => (
          <div key={c} className="card stat"><div className={`si si-${t}`}><I size={22} /></div><div><div className="lbl">{c} sent today</div><div className="val">{notifLog.filter((n) => n.channel === c && String(n.time).startsWith(TODAY)).length}</div></div></div>
        ))}
      </div>
      <div className="card">
        <div style={{ padding: '0 18px' }}><Tabs tabs={[{ value: 'templates', label: 'Automation Rules' }, { value: 'log', label: 'Delivery Log', count: notifLog.length }, { value: 'enquiries', label: 'Website Enquiries', count: enquiries.filter((m) => !m.handled).length }]} value={tab} onChange={setTab} /></div>
        <div className="table-wrap">
          {tab === 'enquiries' ? (
            <>
              <table className="table">
                <thead><tr><th>From</th><th>Subject</th><th>Message</th><th>Received</th><th className="right">Action</th></tr></thead>
                <tbody>{enqRows.map((m) => (
                  <tr key={m.id}><td><b>{m.name}</b><div className="xs muted">{m.phone}</div><div className="xs muted">{m.email}</div></td><td>{m.subject}</td><td>{m.message}</td><td className="small muted">{fmtDateTime(m.time)}</td>
                    <td className="right">{m.handled ? <Badge tone="b-green">Replied</Badge> : <><a className="btn btn-ghost btn-sm" href={`mailto:${m.email}?subject=${encodeURIComponent(`Royal Stay: ${m.subject}`)}`}>Reply</a><button className="btn btn-primary btn-sm" onClick={() => act('ENQUIRY_DONE', { id: m.id })}>Mark replied</button></>}</td></tr>
                ))}</tbody>
              </table>
              {!enquiries.length && <div className="empty small">No website enquiries yet</div>}
              {enqPager}
            </>
          ) : tab === 'templates' ? (
            <table className="table">
              <thead><tr><th>Event</th><th>Audience</th><th>Email</th><th>SMS</th><th>WhatsApp</th></tr></thead>
              <tbody>{templates.map((t) => (
                <tr key={t.id}><td><b>{t.event}</b></td><td><Badge tone={t.audience === 'Staff' ? 'b-purple' : 'b-blue'} plain>{t.audience}</Badge></td>
                  {['email', 'sms', 'whatsapp'].map((ch) => <td key={ch}><Toggle on={t[ch]} onClick={() => act('TOGGLE_TEMPLATE', { id: t.id, ch })} /></td>)}</tr>
              ))}</tbody>
            </table>
          ) : (
            <>
              <table className="table notif-log">
                <thead><tr><th>Recipient</th><th>Event</th><th>Channel</th><th>Time</th><th>Status</th></tr></thead>
                <tbody>{logRows.map((n) => <tr key={n.id}><td className="nl-to"><b>{n.to}</b></td><td className="nl-ev">{n.event}</td><td className="nl-ch">{n.channel}</td><td className="nl-time small muted">{fmtDateTime(n.time)}</td><td className="nl-st"><Badge>{n.status}</Badge></td></tr>)}</tbody>
              </table>
              {!notifLog.length && <div className="empty small">No notifications yet</div>}
            </>
          )}
        </div>
        {tab === 'log' && logPager}
      </div>
      <Modal open={compose} onClose={() => setCompose(false)} title="Send Important Hotel Update" footer={<><button className="btn btn-light" onClick={() => setCompose(false)}>Cancel</button><button className="btn btn-primary" onClick={() => { const bad = textError(m.msg, { min: 10, max: 1000, what: 'Message' }); setMErr(bad); if (bad) return; sendUpdate(); }}><Send size={15} /> Send</button></>}>
        <div className="col gap-16">
          <Field label="Recipients"><select className="select" value={m.to} onChange={(e) => setM({ ...m, to: e.target.value })}>{['All in-house guests', 'Arrivals today', 'All upcoming bookings', 'All staff'].map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Channel"><select className="select" value={m.channel} onChange={(e) => setM({ ...m, channel: e.target.value })}>{['WhatsApp', 'Email', 'SMS'].map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Message *" error={mErr} hint={`${m.msg.length}/1000`}><textarea className={`textarea ${mErr ? 'invalid' : ''}`} maxLength={1000} value={m.msg} onChange={(e) => { setM({ ...m, msg: e.target.value }); setMErr(''); }} placeholder="e.g. The rooftop pool will be closed for maintenance on 28 Nov from 10 AM–2 PM." /></Field>
        </div>
      </Modal>
    </>
  );
}

/* ======================= Audit log ======================= */
export function AuditLog() {
  const { audit } = useStore();
  const [q, setQ] = useState('');
  const list = audit.filter((a) => JSON.stringify(a).toLowerCase().includes(q.toLowerCase()));
  const [rows, pager] = usePaged(list, 20);
  return (
    <>
      <PageHead title="Audit Trail" sub="Every booking, payment, status change, cancellation and refund — with user and timestamp.">
        <button className="btn btn-light" onClick={() => exportCSV('audit-log.csv', audit)}>Export CSV</button>
      </PageHead>
      <div className="card">
        <div className="card-head"><SuggestInput style={{ width: 300 }} placeholder="Search actions…" value={q} onChange={setQ}
          items={audit.flatMap((a) => [{ text: a.action, hint: 'Action' }, { text: a.user, hint: 'User' }, { text: (String(a.detail).match(/RS-\d{4}-\d+/) || [''])[0], hint: 'Booking ID' }])} /></div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Time</th><th>User</th><th>Action</th><th>Details</th></tr></thead>
            <tbody>{rows.map((a, i) => <tr key={i}><td className="small muted">{fmtDateTime(a.time)}</td><td><b>{a.user}</b></td><td><Badge tone="b-blue" plain>{a.action}</Badge></td><td className="small">{a.detail}</td></tr>)}</tbody>
          </table>
        </div>
        {pager}
      </div>
    </>
  );
}
