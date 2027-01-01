import { useId, useState } from 'react';
import { formatDay } from '../format.js';
import Calendar from './Calendar.jsx';
import Dialog from './Dialog.jsx';

// One date in a form. It sends its value under `name`, like an input.
export default function DateField({ label, name, defaultValue = '', required, emptyText = 'Any day' }) {
  const [date, setDate] = useState(defaultValue);
  const [isOpen, setIsOpen] = useState(false);
  const id = useId();
  const choose = (next) => {
    setDate(next);
    setIsOpen(false);
  };

  return (
    <div className="field">
      <span id={`${id}-label`}>{label}</span>
      <button type="button" id={id} className="picker" aria-haspopup="dialog" aria-labelledby={`${id}-label ${id}`} onClick={() => setIsOpen(true)}>
        {date ? formatDay(date) : emptyText}
      </button>
      <input type="hidden" name={name} value={date} />
      {isOpen && (
        <Dialog title={label} className="date-dialog" onClose={() => setIsOpen(false)}>
          <Calendar
            start={date || undefined}
            describe={(day) => ({ className: day === date ? 'start end' : undefined, chosen: day === date })}
            onPick={choose}
          />
          <div className="actions">
            {!required && (
              <button type="button" className="button quiet" onClick={() => choose('')}>
                {emptyText}
              </button>
            )}
            <button type="button" className="button quiet" onClick={() => setIsOpen(false)}>
              Close
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
