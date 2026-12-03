import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ServiceModal, { addPendingAddons, readPendingAddons } from './ServiceModal';
import { useToast } from './ui';

/** Website button: opens the service's details pop-up, then carries the choice into the room booking. */
export default function ServiceAddButton({ service }) {
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const toast = useToast();
  return (
    <>
      <button type="button" className="btn btn-gold btn-sm" onClick={() => setOpen(true)}>View &amp; Add</button>
      {open && (
        <ServiceModal service={service} current={readPendingAddons().filter((l) => l.id === service.id)} onClose={() => setOpen(false)}
          onConfirm={(lines) => {
            addPendingAddons(service.id, lines);
            setOpen(false);
            toast(`${service.name} added. Now choose your room.`);
            nav('/book');
          }} />
      )}
    </>
  );
}
