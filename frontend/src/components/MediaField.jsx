import { useState } from 'react';
import { Upload, X, Loader2 } from 'lucide-react';
import { useToast } from './ui';
import { uploadMedia } from '../utils/hotel';

const isVideo = (url) => /\.(mp4|webm)$/i.test(url);

/** Upload one or many photos / videos and show them as removable thumbnails. `items` is a list of URLs. */
export default function MediaField({ label, hint, items, onChange, accept = 'image/jpeg,image/png,image/webp', multiple }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const add = async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    if (!files.length) return;
    setBusy(true);
    const urls = [];
    for (const file of files) {
      try { urls.push(await uploadMedia(file)); } catch (err) { toast(`${file.name}: ${err.message}`, 'error'); }
    }
    setBusy(false);
    if (urls.length) onChange(multiple ? [...items, ...urls] : urls.slice(-1));
  };
  return (
    <div className="media-field">
      <div className="small bold">{label}</div>
      {hint && <div className="hint">{hint}</div>}
      <div className="media-grid">
        {items.map((url) => (
          <div key={url} className="media-item">
            {isVideo(url) ? <video src={url} muted preload="metadata" /> : <img src={url} alt="" />}
            <button type="button" onClick={() => onChange(items.filter((x) => x !== url))} aria-label="Remove file"><X size={13} /></button>
          </div>
        ))}
        <label className="media-add">
          <input type="file" hidden accept={accept} multiple={multiple} onChange={add} disabled={busy} />
          {busy ? <Loader2 size={18} className="spin" /> : <Upload size={18} />}
          <span>{busy ? 'Uploading…' : multiple || !items.length ? 'Upload' : 'Replace'}</span>
        </label>
      </div>
    </div>
  );
}
