// Age of the primary guest: digits only, and red as soon as the age is under 18.
import { useState } from 'react';
import { ADULT_AGE, digits } from '../utils/validate';

export default function AgeInput({ value, onChange, error, style, placeholder = '18+' }) {
  const [typing, setTyping] = useState(false);
  const text = String(value ?? '');
  // a single digit may still grow into 18 or more, so wait for the second digit or for the box to be left
  const young = text !== '' && Number(text) < ADULT_AGE && (!typing || text.length >= 2);
  const message = young ? 'Not allowed: guest must be 18 or older' : error;
  return (
    <div style={style}>
      <input className={`input ${message ? 'invalid' : ''}`} inputMode="numeric" placeholder={placeholder} value={text} aria-label="Age" aria-invalid={!!message}
        onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} onChange={(e) => onChange(digits(e.target.value, 3))} />
      {message && <div className="err">{message}</div>}
    </div>
  );
}
