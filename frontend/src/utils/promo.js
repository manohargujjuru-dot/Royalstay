import { useEffect, useState } from 'react';
import { API_MODE, api } from '../api/client';
import { COUPONS } from '../data/mock';

/** Coupons the hotel has switched on AND marked "Show on website" (Payments → Coupons): [{ code, label, category, … }]. */
export function useOffers() {
  const [offers, setOffers] = useState([]);
  useEffect(() => {
    let alive = true;
    const load = API_MODE
      ? api.get('/coupons/offers').catch(() => [])
      : Promise.resolve(Object.entries(COUPONS).map(([code, c]) => ({ code, ...c })).filter((c) => c.active !== false && c.showOnSite !== false));
    load.then((list) => alive && setOffers(list.filter(Boolean)));
    return () => { alive = false; };
  }, []);
  return offers;
}
