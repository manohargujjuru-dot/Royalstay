import { useState } from 'react';
import { Plus, Pencil, Trash2, Rotate3d, LayoutGrid, List } from 'lucide-react';
import { PageHead, Tabs, Badge, Modal, Field, Img, Pills, useToast } from '../../components/ui';
import { useStore } from '../../context/HotelStore';
import { useAuth } from '../../context/AuthContext';
import { AMENITIES } from '../../data/mock';
import MediaField from '../../components/MediaField';
import RoomTour from '../../components/tour';
import { useConfirm } from '../../components/ConfirmDialog';
import { defaultPhotos } from '../../utils/roomPhotos';
import { wholeNumber, rangeError, textError, titleError, firstErrors } from '../../utils/validate';
import { inr } from '../../utils/helpers';

const STATUSES = ['Available', 'Occupied', 'Reserved', 'Cleaning', 'Maintenance', 'Blocked'];
const blankCat = { id: '', name: '', rate: 0, extraBed: 0, adults: 2, children: 0, bed: 'King Bed', size: 300, desc: '', amenities: [], images: [], videos: [], pano: '', status: 'Active' };

export function RoomBoard({ rooms, categories, onClick }) {
  return (
    <>
      <div className="legend mb-16">
        {[['Available', '#10B981'], ['Occupied', '#092647'], ['Reserved', '#3B82F6'], ['Cleaning', '#F59E0B'], ['Maintenance', '#EF4444'], ['Blocked', '#6b7280']].map(([l, c]) => <span key={l}><i style={{ background: c }} />{l} ({rooms.filter((r) => r.status === l).length})</span>)}
      </div>
      {[...new Set(rooms.map((r) => r.floor))].map((fl) => (
        <div key={fl} className="mb-24">
          <div className="xs muted bold mb-8" style={{ textTransform: 'uppercase', letterSpacing: '.1em' }}>Floor {fl}</div>
          <div className="room-board">
            {rooms.filter((r) => r.floor === fl).map((r) => (
              <div key={r.no} className={`rb s-${r.status.toLowerCase()}`} onClick={() => onClick?.(r)}>
                <div className="no">{r.no}</div>
                <div className="cat">{categories.find((c) => c.id === r.categoryId)?.name.replace(' Room', '')}</div>
                <div className="mt-8"><Badge>{r.status}</Badge></div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

export default function RoomsAdmin() {
  const { categories, rooms, bookings, act } = useStore();
  const { user } = useAuth();
  const toast = useToast();
  const ask = useConfirm();
  const [tab, setTab] = useState('categories');
  const [edit, setEditRaw] = useState(null);
  const [catErr, setCatErr] = useState({});
  const [roomErr, setRoomErr] = useState({});
  const setEdit = (v) => { setEditRaw(v); if (!v || !edit || v.id !== edit.id) setCatErr({}); };
  // one field changed: store it and clear that field's message
  const setC = (k, v) => { setEditRaw((e) => ({ ...e, [k]: v })); setCatErr((x) => ({ ...x, [k]: '' })); };
  const inv = (err) => `input ${err ? 'invalid' : ''}`;
  const [addRoom, setAddRoom] = useState(null);
  const [roomView, setRoomView] = useState('Board');
  const [filter, setFilter] = useState('All');
  const [statusModal, setStatusModal] = useState(null);
  const [panoRoom, setPanoRoom] = useState(null); // { ...room, draft }
  const [preview, setPreview] = useState(null);

  const saveCat = () => {
    const twin = categories.find((c) => c.id !== edit.id && c.name.trim().toLowerCase() === edit.name.trim().toLowerCase());
    const found = firstErrors({
      name: titleError(edit.name, 'Category name') || (twin ? `"${twin.name}" already exists. Edit that one instead` : ''),
      rate: rangeError(edit.rate, 100, 1000000, 'Rate'),
      extraBed: rangeError(edit.extraBed, 0, 100000, 'Extra bed charge') || (Number(edit.extraBed) > Number(edit.rate) ? 'Extra bed charge cannot be more than the room rate' : ''),
      adults: rangeError(edit.adults, 1, 10, 'Max adults'),
      children: rangeError(edit.children, 0, 10, 'Max children'),
      size: rangeError(edit.size, 50, 10000, 'Room size'),
      desc: textError(edit.desc, { max: 1000, what: 'Description' }),
    });
    setCatErr(found);
    if (Object.keys(found).length) return toast({ type: 'warning', title: 'Check the form', message: 'Please fix the fields marked in red.' });
    const id = edit.id || edit.name.toLowerCase().replace(/\W+/g, '-');
    act('UPSERT_CATEGORY', { ...edit, id, rate: Number(edit.rate), extraBed: Number(edit.extraBed), adults: Number(edit.adults), children: Number(edit.children), size: Number(edit.size), // no uploaded photos left → store the category's built-in photos so the original pictures return
      images: edit.uploads?.length ? edit.uploads : defaultPhotos(id), pano: edit.pano || categories[0].pano }, user.name);
    toast(`Category "${edit.name}" saved`);
    setEdit(null);
  };
  const saveRoom = () => {
    const found = firstErrors({
      no: !/^[1-9]\d{2}$/.test(addRoom.no) ? 'Room number must be 3 digits and start with the floor 1–9 (e.g. 107)'
        : rooms.some((r) => r.no === addRoom.no) ? `Room ${addRoom.no} already exists` : '',
      categoryId: addRoom.categoryId ? '' : 'Choose a category',
    });
    setRoomErr(found);
    if (Object.keys(found).length) return;
    act('ADD_ROOM', { ...addRoom, floor: Number(addRoom.no[0]) }, user.name);
    toast(`Room ${addRoom.no} added`);
    setAddRoom(null);
  };
  // only an unused category can go; the server refuses one with rooms, bookings or coupons and explains why
  const delCat = async (c) => {
    const catRooms = rooms.filter((r) => r.categoryId === c.id);
    const catBookings = bookings.filter((b) => b.categoryId === c.id).length;
    const details = (
      <>
        <div className="cfm-item"><img src={c.images[0]} alt="" /><div><b>{c.name}</b><small>{inr(c.rate)} / night · {c.bed} · {c.size} sq.ft</small></div></div>
        <div className="cfm-facts">
          <span className={catRooms.length ? 'bad' : 'good'}>{catRooms.length} room{catRooms.length === 1 ? '' : 's'}</span>
          <span className={catBookings ? 'bad' : 'good'}>{catBookings} booking{catBookings === 1 ? '' : 's'}</span>
          <span>{c.status}</span>
        </div>
      </>
    );
    if (catRooms.length) {
      return ask({
        tone: 'warning', alert: true, title: "This category can't be deleted yet", details,
        message: `${c.name} still has ${catRooms.length} room(s): ${catRooms.map((r) => r.no).join(', ')}. Move them to another category or remove them first.`,
        confirmText: 'OK, got it',
        extra: { label: 'Show its rooms', onClick: () => { setFilter(c.id); setTab('rooms'); } },
      });
    }
    if (catBookings) {
      return ask({
        tone: 'warning', title: "This category can't be deleted", details,
        message: `${c.name} has ${catBookings} booking(s) in its history, so deleting it would break those records. You can set it to Inactive instead, which hides it from the website.`,
        confirmText: c.status === 'Inactive' ? 'OK' : 'Set to Inactive',
        onConfirm: c.status === 'Inactive' ? undefined : async () => {
          const ok = await act('UPSERT_CATEGORY', { ...c, images: c.uploads?.length ? c.uploads : c.images, status: 'Inactive' }, user.name);
          if (ok !== false) toast(`${c.name} is now Inactive and hidden from the website`);
          return ok;
        },
      });
    }
    await ask({
      tone: 'danger', title: `Delete "${c.name}"?`, details,
      message: 'This category has no rooms and no bookings. Deleting it cannot be undone.',
      confirmText: 'Delete category',
      onConfirm: async () => {
        const ok = await act('DELETE_CATEGORY', { id: c.id, name: c.name }, user.name);
        if (ok !== false) toast(`Category "${c.name}" deleted`);
        return ok;
      },
    });
  };
  const getCat = (id) => categories.find((c) => c.id === id)?.name || id;
  const delRoom = (r) => {
    if (bookings.some((b) => b.roomNo === r.no && ['Confirmed', 'Checked-in'].includes(b.status))) return toast('Room has active bookings and cannot be removed', 'error');
    ask({
      tone: 'danger', title: `Remove room ${r.no}?`, confirmText: 'Remove room',
      message: 'The room is taken out of the inventory. A room with booking history cannot be removed; set it to Blocked instead.',
      details: <div className="cfm-facts" style={{ marginTop: 0 }}><span>Room {r.no}</span><span>{getCat(r.categoryId)}</span><span>Floor {r.floor}</span><span>{r.status}</span></div>,
      onConfirm: async () => {
        const ok = await act('DELETE_ROOM', { no: r.no }, user.name);
        if (ok !== false) toast(`Room ${r.no} removed`);
        return ok;
      },
    });
  };

  const list = rooms.filter((r) => filter === 'All' || r.categoryId === filter);

  return (
    <>
      <PageHead title="Rooms & Categories" sub="Room categories define pricing & features; physical rooms (101, 102…) belong to a category.">
        {tab === 'categories' ? <button className="btn btn-gold" onClick={() => setEdit({ ...blankCat })}><Plus size={16} /> Add Category</button> : <button className="btn btn-gold" onClick={() => { setRoomErr({}); setAddRoom({ no: '', categoryId: categories[0]?.id || '', status: 'Available' }); }}><Plus size={16} /> Add Room</button>}
      </PageHead>
      <div className="card mb-24" style={{ padding: '0 18px' }}><Tabs tabs={[{ value: 'categories', label: 'Room Categories', count: categories.length }, { value: 'rooms', label: 'Physical Rooms', count: rooms.length }]} value={tab} onChange={setTab} /></div>

      {tab === 'categories' && (
        <div className="grid g-2">
          {categories.map((c) => (
            <div key={c.id} className="card" style={{ overflow: 'hidden' }}>
              <div className="row" style={{ alignItems: 'stretch', gap: 0 }}>
                <div style={{ width: 200, flexShrink: 0, position: 'relative' }} className="hide-sm"><Img src={c.images[0]} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
                <div style={{ padding: 18, flex: 1 }}>
                  <div className="row between"><b className="navy serif" style={{ fontSize: 18 }}>{c.name}</b><Badge>{c.status}</Badge></div>
                  <div className="price mt-8" style={{ fontSize: 20 }}>{inr(c.rate)} <small>/ night · extra bed {inr(c.extraBed)}</small></div>
                  <div className="xs muted mt-8">{c.bed} · {c.size} sq.ft · {c.adults} adults, {c.children} children</div>
                  <div className="xs muted">{c.amenities.length} amenities · {c.images.length} photos · <Rotate3d size={12} /> 360° view</div>
                  <div className="row between mt-16">
                    <span className="small"><b>{rooms.filter((r) => r.categoryId === c.id).length}</b> rooms: {rooms.filter((r) => r.categoryId === c.id).map((r) => r.no).join(', ')}</span>
                    <span className="row gap-8"><button className="btn btn-ghost btn-sm" onClick={() => setPreview(c)}><Rotate3d size={14} /> 360°</button><button className="btn btn-light btn-sm" onClick={() => setEdit({ videos: [], ...c })}><Pencil size={14} /> Edit</button><button className="btn btn-ghost btn-icon btn-sm" title={`Delete ${c.name}`} aria-label={`Delete ${c.name}`} onClick={() => delCat(c)}><Trash2 size={15} color="var(--error)" /></button></span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'rooms' && (
        <div className="card">
          <div className="card-head">
            <div className="row wrap">
              <select className="select" style={{ width: 200 }} value={filter} onChange={(e) => setFilter(e.target.value)}><option value="All">All categories</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            </div>
            <div className="pills">
              <button className={`pill ${roomView === 'Board' ? 'active' : ''}`} onClick={() => setRoomView('Board')} title="Board view" aria-label="Board view"><LayoutGrid size={14} /></button>
              <button className={`pill ${roomView === 'List' ? 'active' : ''}`} onClick={() => setRoomView('List')} title="List view" aria-label="List view"><List size={14} /></button>
            </div>
          </div>
          <div className="card-body">
            {roomView === 'Board' ? <RoomBoard rooms={list} categories={categories} onClick={setStatusModal} /> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Room No.</th><th>Category</th><th>Floor</th><th>Rate</th><th>360° View</th><th>Status</th><th className="right">Actions</th></tr></thead>
                  <tbody>
                    {list.map((r) => {
                      const c = categories.find((x) => x.id === r.categoryId);
                      return (
                        <tr key={r.no}>
                          <td><b className="navy">{r.no}</b></td><td>{c?.name}</td><td>{r.floor}</td><td>{inr(c?.rate)}</td>
                          <td><button type="button" className="btn btn-light btn-sm" onClick={() => setPanoRoom({ ...r, draft: r.pano || '' })}><Rotate3d size={14} /> {r.pano ? 'Own view' : 'Set view'}</button></td>
                          <td><select className="select" style={{ width: 150, padding: '6px 10px' }} value={r.status} onChange={(e) => { act('ROOM_STATUS', { no: r.no, status: e.target.value }, user.name); toast(`Room ${r.no} → ${e.target.value}`); }}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></td>
                          <td className="right"><button className="btn btn-ghost btn-icon" onClick={() => delRoom(r)}><Trash2 size={16} color="var(--error)" /></button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? `Edit ${edit.name}` : 'New Room Category'} size="lg" footer={<><button className="btn btn-light" onClick={() => setEdit(null)}>Cancel</button><button className="btn btn-primary" onClick={saveCat}>Save Category</button></>}>
        {edit && (
          <div className="form-grid">
            <Field label="Category Name *" error={catErr.name}><input className={inv(catErr.name)} maxLength={60} value={edit.name} onChange={(e) => setC('name', e.target.value)} placeholder="e.g. Deluxe Room" /></Field>
            <Field label="Status"><select className="select" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}><option>Active</option><option>Inactive</option></select></Field>
            <Field label="Base Rate / night (₹) *" error={catErr.rate}><input className={inv(catErr.rate)} inputMode="numeric" value={edit.rate} onChange={(e) => setC('rate', wholeNumber(e.target.value, 7))} /></Field>
            <Field label="Extra Bed Charge (₹) *" error={catErr.extraBed}><input className={inv(catErr.extraBed)} inputMode="numeric" value={edit.extraBed} onChange={(e) => setC('extraBed', wholeNumber(e.target.value, 6))} /></Field>
            <Field label="Max Adults *" error={catErr.adults}><input className={inv(catErr.adults)} inputMode="numeric" value={edit.adults} onChange={(e) => setC('adults', wholeNumber(e.target.value, 2))} /></Field>
            <Field label="Max Children *" error={catErr.children}><input className={inv(catErr.children)} inputMode="numeric" value={edit.children} onChange={(e) => setC('children', wholeNumber(e.target.value, 2))} /></Field>
            <Field label="Bed Type"><select className="select" value={edit.bed} onChange={(e) => setEdit({ ...edit, bed: e.target.value })}>{['Queen Bed', 'King Bed', 'Twin Beds', 'King Bed + Sofa Bed', 'Super King Bed'].map((b) => <option key={b}>{b}</option>)}</select></Field>
            <Field label="Room Size (sq.ft) *" error={catErr.size}><input className={inv(catErr.size)} inputMode="numeric" value={edit.size} onChange={(e) => setC('size', wholeNumber(e.target.value, 5))} /></Field>
            <Field label="Description" className="full" error={catErr.desc} hint={`${(edit.desc || '').length}/1000`}><textarea className={`textarea ${catErr.desc ? 'invalid' : ''}`} maxLength={1000} value={edit.desc} onChange={(e) => setC('desc', e.target.value)} /></Field>
            <div className="full">
              <label className="small bold">Facilities / Amenities</label>
              <div className="grid g-4 mt-8" style={{ gap: 8 }}>
                {AMENITIES.map((a) => (
                  <label key={a} className="check small"><input type="checkbox" checked={edit.amenities.includes(a)} onChange={() => setEdit({ ...edit, amenities: edit.amenities.includes(a) ? edit.amenities.filter((x) => x !== a) : [...edit.amenities, a] })} /> {a}</label>
                ))}
              </div>
            </div>
            <div className="full"><MediaField label="Room photographs" multiple items={edit.uploads || []} onChange={(uploads) => setEdit({ ...edit, uploads })}
              hint={edit.uploads?.length ? 'Your photos are shown on the website. Delete them all to bring back the original photos.' : 'Showing the original photos. Upload your own to replace them.'} /></div>
            <div className="full"><MediaField label="Room videos" hint="MP4 or WEBM, up to 25 MB" multiple accept="video/mp4,video/webm" items={edit.videos || []} onChange={(videos) => setEdit({ ...edit, videos })} /></div>
            <div className="full"><MediaField label="360° panorama" hint="Equirectangular JPG taken with a 360° camera, 2:1 ratio" items={edit.pano ? [edit.pano] : []} onChange={(v) => setEdit({ ...edit, pano: v[0] || '' })} /></div>
          </div>
        )}
      </Modal>

      <Modal open={!!preview} onClose={() => setPreview(null)} title={`${preview?.name} — 360° preview`} size="lg">
        {preview && <RoomTour cat={preview} height={420} />}
      </Modal>

      <Modal open={!!addRoom} onClose={() => setAddRoom(null)} title="Add Physical Room" footer={<><button className="btn btn-light" onClick={() => setAddRoom(null)}>Cancel</button><button className="btn btn-primary" onClick={saveRoom}>Add Room</button></>}>
        {addRoom && (
          <div className="form-grid">
            <Field label="Room Number *" hint="3 digits; the first digit is the floor" error={roomErr.no}><input className={inv(roomErr.no)} inputMode="numeric" value={addRoom.no} maxLength={3} onChange={(e) => { setAddRoom({ ...addRoom, no: wholeNumber(e.target.value, 3) }); setRoomErr({}); }} placeholder="107" /></Field>
            <Field label="Category *" error={roomErr.categoryId}><select className="select" value={addRoom.categoryId} onChange={(e) => setAddRoom({ ...addRoom, categoryId: e.target.value })}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
            <Field label="Initial Status" className="full"><select className="select" value={addRoom.status} onChange={(e) => setAddRoom({ ...addRoom, status: e.target.value })}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></Field>
          </div>
        )}
      </Modal>

      <Modal open={!!panoRoom} onClose={() => setPanoRoom(null)} title={`Room ${panoRoom?.no} — 360° view`} size="lg"
        footer={<><button type="button" className="btn btn-light" onClick={() => setPanoRoom(null)}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={async () => { if (await act('ROOM_PANO', { no: panoRoom.no, pano: panoRoom.draft }, user.name)) { toast(panoRoom.draft ? `Room ${panoRoom.no} now has its own 360° view` : `Room ${panoRoom.no} uses the ${categories.find((c) => c.id === panoRoom.categoryId)?.name} view`); setPanoRoom(null); } }}>Save</button></>}>
        {panoRoom && (
          <>
            <p className="small muted mb-16">Guests booking online see this view when they choose room {panoRoom.no}. Leave it empty to show the room type's 360° view.</p>
            <MediaField label="360° panorama for this room" hint="Equirectangular JPG from a 360° camera (2:1 ratio)" items={panoRoom.draft ? [panoRoom.draft] : []} onChange={(v) => setPanoRoom({ ...panoRoom, draft: v[0] || '' })} />
            <div className="mt-16"><RoomTour key={panoRoom.draft} cat={categories.find((c) => c.id === panoRoom.categoryId)} room={{ no: panoRoom.no, pano: panoRoom.draft }} height={320} /></div>
          </>
        )}
      </Modal>

      <Modal open={!!statusModal} onClose={() => setStatusModal(null)} title={`Room ${statusModal?.no}`}>
        {statusModal && (
          <>
            <p className="muted small mb-16">{categories.find((c) => c.id === statusModal.categoryId)?.name} · Floor {statusModal.floor} · Current: <Badge>{statusModal.status}</Badge></p>
            <Pills options={STATUSES} value={statusModal.status} onChange={(s) => { act('ROOM_STATUS', { no: statusModal.no, status: s }, user.name); toast(`Room ${statusModal.no} → ${s}`); setStatusModal(null); }} />
            <div className="row between wrap mt-24" style={{ paddingTop: 14, borderTop: '1px solid var(--border)' }}>
              <span className="small">360° view: <b>{statusModal.pano ? 'own view uploaded' : 'uses the room type view'}</b></span>
              <button type="button" className="btn btn-light btn-sm" onClick={() => { const r = rooms.find((x) => x.no === statusModal.no) || statusModal; setStatusModal(null); setPanoRoom({ ...r, draft: r.pano || '' }); }}><Rotate3d size={14} /> {statusModal.pano ? 'Change 360° view' : 'Set 360° view'}</button>
            </div>
          </>
        )}
      </Modal>
    </>
  );
}
