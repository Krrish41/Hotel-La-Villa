import { useCallback, useId, useState, useSyncExternalStore } from 'react';
import { formatDate, nightsBetween } from '../../backend/dates.js';
import { MAX_NIGHTS, ROOM_RATES } from '../../backend/pricing.js';
import { useApi } from '../api.js';
import { count, formatDay, formatMoney } from '../format.js';
import Calendar, { shift } from './Calendar.jsx';
import Dialog from './Dialog.jsx';

const wide = matchMedia('(min-width: 760px)');
const useIsWide = () => useSyncExternalStore((tell) => (wide.addEventListener('change', tell), () => wide.removeEventListener('change', tell)), () => wide.matches);

const FEW = 5; // from here on the calendar says how many rooms are left

// What a night costs and how many rooms are left: of one kind, or the cheapest of all kinds that are free.
function offer(free, roomType) {
  if (!free) return null;
  const types = Object.keys(ROOM_RATES).filter((type) => free[type] > 0 && (!roomType || type === roomType));
  return {
    rooms: types.reduce((sum, type) => sum + free[type], 0),
    price: types.length ? Math.min(...types.map((type) => ROOM_RATES[type])) : null,
  };
}

function StayDialog({ stay, roomType, onClose, onDone }) {
  const today = formatDate(new Date());
  const isWide = useIsWide();
  const [checkIn, setCheckIn] = useState(stay.checkIn);
  const [checkOut, setCheckOut] = useState(stay.checkOut);
  const [pointed, setPointed] = useState(null);
  const [span, setSpan] = useState(null);
  const onMonths = useCallback((from, to) => setSpan(`/api/calendar?from=${from}&to=${to}`), []);
  const { data, error, reload } = useApi(span);
  const nights = new Map(data?.nights.map((n) => [n.date, offer(n.free, roomType)]));

  const isChoosingEnd = checkIn && !checkOut;
  const end = checkOut ?? (isChoosingEnd && pointed > checkIn ? pointed : null);
  const isSoldOut = (date) => nights.get(date)?.rooms === 0;
  // The first night after the check-in without a room. A guest can still leave on that day.
  const wallDate = isChoosingEnd ? [...nights.keys()].find((date) => date >= checkIn && isSoldOut(date)) : undefined;
  const canEnd = (date) => isChoosingEnd && date > checkIn && nightsBetween(checkIn, date) <= MAX_NIGHTS && !(wallDate && date > wallDate);

  const describe = (date) => {
    const night = nights.get(date);
    const isPast = date < today;
    const isIn = checkIn && end && date > checkIn && date < end;
    const disabled = isPast || (isSoldOut(date) && !canEnd(date));
    return {
      disabled,
      chosen: date === checkIn || date === checkOut,
      className: [date === checkIn && 'start', date === (end ?? checkIn) && 'end', isIn && 'in', isSoldOut(date) && 'sold-out'].filter(Boolean).join(' ') || undefined,
      note: isPast || !night ? undefined : night.price ? night.price.toLocaleString('en-IN') : 'Full',
      second: !isPast && night?.rooms > 0 && night.rooms <= FEW ? `${night.rooms} left` : undefined,
      label: isPast
        ? 'in the past'
        : [
            date === checkIn && 'check-in',
            date === checkOut && 'check-out',
            night && (night.price ? `${roomType ? '' : 'from '}${formatMoney(night.price)}, ${count(night.rooms, 'room')} free` : 'no room free'),
          ]
            .filter(Boolean)
            .join(', '),
    };
  };
  const pick = (date) => {
    if (canEnd(date)) return setCheckOut(date);
    setCheckIn(date);
    setCheckOut(null);
    setPointed(null);
  };

  const length = checkIn && checkOut ? nightsBetween(checkIn, checkOut) : 0;
  return (
    <Dialog title="When do you want to stay?" className="stay-dialog" onClose={onClose}>
      <p className="stay-dates" aria-live="polite">
        <span className={isChoosingEnd ? undefined : 'next'}>{checkIn ? formatDay(checkIn) : 'Check-in'}</span>
        <i aria-hidden="true" />
        <span className={isChoosingEnd ? 'next' : undefined}>{checkOut ? formatDay(checkOut) : 'Choose the check-out day'}</span>
      </p>
      <Calendar start={checkIn} months={isWide ? 2 : 1} earliest={today} {...{ describe, onMonths }} onPick={pick} onPoint={setPointed} />
      {error && (
        <p className="error" role="alert">
          {error}{' '}
          <button type="button" className="link" onClick={reload}>
            Try again
          </button>
        </p>
      )}
      <div className="actions">
        <button type="button" className="button" disabled={!length} onClick={() => onDone({ checkIn, checkOut })}>
          {length ? `Choose ${count(length, 'night')}` : 'Choose two days'}
        </button>
        <button type="button" className="button quiet" onClick={onClose}>
          Close
        </button>
        <p>{roomType ? 'Price of a night in ₹, for one room of this type.' : 'Lowest price of a night in ₹, of the rooms that are still free.'}</p>
      </div>
    </Dialog>
  );
}

// Check-in and check-out in one field. With `onSubmit` a button follows, without it every new stay goes to `onChange`.
export default function StayForm({ checkIn: savedCheckIn, checkOut: savedCheckOut, roomType, submitLabel = 'Show free rooms', onChange, onSubmit }) {
  const today = formatDate(new Date());
  const [stay, setStay] = useState({ checkIn: savedCheckIn ?? today, checkOut: savedCheckOut ?? shift(today, 1) });
  const [isOpen, setIsOpen] = useState(false);
  const id = useId();
  const take = (next) => {
    setStay(next);
    setIsOpen(false);
    onChange?.(next);
  };

  return (
    <div className="stay-form">
      <button type="button" className="stay-field" aria-haspopup="dialog" aria-describedby={`${id}-nights`} onClick={() => setIsOpen(true)}>
        <span>
          <small>Check-in</small>
          {formatDay(stay.checkIn)}
        </span>
        <i aria-hidden="true" />
        <span>
          <small>Check-out</small>
          {formatDay(stay.checkOut)}
        </span>
        <em id={`${id}-nights`}>{count(nightsBetween(stay.checkIn, stay.checkOut), 'night')}</em>
      </button>
      {onSubmit && (
        <button type="button" className="button" onClick={() => onSubmit(stay)}>
          {submitLabel}
        </button>
      )}
      {isOpen && <StayDialog stay={stay} roomType={roomType} onClose={() => setIsOpen(false)} onDone={take} />}
    </div>
  );
}
