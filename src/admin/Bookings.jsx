import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { formatDate } from '../../backend/dates.js';
import { AMENITIES, ROOM_RATES } from '../../backend/pricing.js';
import { request, useApi } from '../api.js';
import Choice from '../components/Choice.jsx';
import DateField from '../components/DateField.jsx';
import Dialog from '../components/Dialog.jsx';
import { EmailField, Field, Form, PhoneField } from '../components/Form.jsx';
import { downloadCsv } from '../csv.js';
import { count, formatDay, formatMoney } from '../format.js';
import { useTitle } from '../useTitle.js';
import Loaded from './Loaded.jsx';
import ShowMore, { PAGE_SIZE } from './ShowMore.jsx';

const ROOM_TYPES = Object.keys(ROOM_RATES).map((type) => ({ value: type, label: type }));

const amenityNames = (ids) => AMENITIES.filter((a) => ids.includes(a.id)).map((a) => a.name).join(', ');

function exportBookings(bookings) {
  downloadCsv(`bookings-${formatDate(new Date())}.csv`, [
    ['Number', 'Name', 'Email', 'Phone', 'Room', 'Check-in', 'Check-out', 'Extras', 'Total in INR', 'Booked on'],
    ...bookings.map((b) => [
      b.id, b.customer_name, b.customer_email, b.customer_phone, b.room_type, b.check_in_date, b.check_out_date,
      amenityNames(b.amenities), b.total_price, b.booking_date,
    ]),
  ]);
}

function Filters({ searchParams, onSearch }) {
  const value = (name) => searchParams.get(name) ?? '';
  const search = (event) => {
    event.preventDefault();
    const filled = [...new FormData(event.currentTarget)].filter(([, text]) => text.trim());
    onSearch(filled);
  };

  return (
    <form className="filters" onSubmit={search}>
      <label>
        Name
        <input name="name" defaultValue={value('name')} />
      </label>
      <label>
        Email
        <input name="email" defaultValue={value('email')} />
      </label>
      <label>
        Phone number
        <input name="phone" defaultValue={value('phone')} />
      </label>
      <Choice label="Room" name="roomType" options={[{ value: '', label: 'All rooms' }, ...ROOM_TYPES]} defaultValue={value('roomType')} />
      <DateField label="Check-in" name="checkIn" defaultValue={value('checkIn')} />
      <DateField label="Check-out" name="checkOut" defaultValue={value('checkOut')} />
      <button className="button">Search</button>
      {searchParams.size > 0 && (
        <button type="button" className="button quiet" onClick={() => onSearch([])}>
          Clear filters
        </button>
      )}
    </form>
  );
}

function EditDialog({ booking, onClose, onSaved }) {
  const [error, setError] = useState('');

  const save = async (event) => {
    const form = new FormData(event.currentTarget);
    const amenities = form.getAll('amenities').map(Number);
    const next = { ...Object.fromEntries(form), total_price: Number(form.get('total_price').replace(',', '.')), amenities };
    // Unchanged fields stay out, so that the server can work out the new price of a changed stay.
    const changes = Object.fromEntries(Object.entries(next).filter(([key, v]) => String(v) !== String(booking[key])));
    if (Object.keys(changes).length === 0) return onClose();
    try {
      await request(`/api/admin/bookings/${booking.id}`, { method: 'PUT', body: changes });
      onSaved();
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <Dialog title={`Edit booking ${booking.id}`} onClose={onClose}>
      <Form onSubmit={save}>
        <Field label="Name" name="customer_name" maxLength={120} defaultValue={booking.customer_name} missing="Enter the name of the guest." />
        <EmailField name="customer_email" defaultValue={booking.customer_email} missing="Enter the email of the guest." />
        <PhoneField name="customer_phone" defaultValue={booking.customer_phone} missing="Enter the phone number of the guest." />
        <Choice label="Room" name="room_type" options={ROOM_TYPES} defaultValue={booking.room_type} />
        <div className="pair">
          <DateField label="Check-in" name="check_in_date" required defaultValue={booking.check_in_date} />
          <DateField label="Check-out" name="check_out_date" required defaultValue={booking.check_out_date} />
        </div>
        <fieldset>
          <legend>Extras</legend>
          {AMENITIES.map((a) => (
            <label key={a.id} className="check">
              <input type="checkbox" name="amenities" value={a.id} defaultChecked={booking.amenities.includes(a.id)} />
              {a.name}
            </label>
          ))}
        </fieldset>
        <Field
          label="Total in INR"
          name="total_price"
          inputMode="decimal"
          pattern="\d+([.,]\d{1,2})?"
          defaultValue={booking.total_price}
          missing="Enter the total."
          wrong="Enter a number such as 12400 or 12400.50."
        />
        <p className="hint">If you change the stay or the extras and leave the total as it is, the total is worked out again.</p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button className="button">Save booking</button>
          <button type="button" className="button quiet" onClick={onClose}>
            Cancel
          </button>
        </div>
      </Form>
    </Dialog>
  );
}

function DeleteDialog({ booking, onClose, onDeleted }) {
  const [error, setError] = useState('');

  const remove = async () => {
    try {
      await request(`/api/admin/bookings/${booking.id}`, { method: 'DELETE' });
      onDeleted();
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <Dialog title={`Delete booking ${booking.id}?`} onClose={onClose}>
      <p>
        {booking.customer_name}, {booking.room_type}, {formatDay(booking.check_in_date)} to {formatDay(booking.check_out_date)}. The
        room becomes free again. This can’t be undone.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <button type="button" className="button danger" onClick={remove}>
          Delete booking
        </button>
        <button type="button" className="button quiet" onClick={onClose}>
          Keep booking
        </button>
      </div>
    </Dialog>
  );
}

function BookingsTable({ bookings, onEdit, onDelete }) {
  const [shown, setShown] = useState(PAGE_SIZE);
  return (
    <>
      <table className="stack">
        <thead>
          <tr>
            <th scope="col">Guest</th>
            <th scope="col">Contact</th>
            <th scope="col">Room</th>
            <th scope="col">Stay</th>
            <th scope="col" className="number">Total</th>
            <th scope="col">
              <span className="visually-hidden">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {bookings.slice(0, shown).map((b) => (
            <tr key={b.id}>
              <td>{b.customer_name}</td>
              <td>
                {b.customer_email}
                <br />
                {b.customer_phone}
              </td>
              <td>
                {b.room_type}
                {b.amenities.length > 0 && <small>{amenityNames(b.amenities)}</small>}
              </td>
              <td className="date">
                {formatDay(b.check_in_date)}
                <br />
                to {formatDay(b.check_out_date)}
              </td>
              <td className="number">{formatMoney(b.total_price)}</td>
              <td className="row-actions">
                <button type="button" className="link" onClick={() => onEdit(b)} aria-label={`Edit booking of ${b.customer_name}`}>
                  Edit
                </button>
                <button type="button" className="link" onClick={() => onDelete(b)} aria-label={`Delete booking of ${b.customer_name}`}>
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ShowMore shown={shown} total={bookings.length} onShow={setShown} />
    </>
  );
}

export default function Bookings() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [open, setOpen] = useState(null);
  const result = useApi(`/api/admin/bookings?${searchParams}`);
  useTitle('Bookings');

  const close = () => setOpen(null);
  const closeAndReload = () => {
    close();
    result.reload();
  };

  return (
    <>
      <h1>Bookings</h1>
      <Filters key={searchParams.toString()} searchParams={searchParams} onSearch={setSearchParams} />
      <Loaded result={result}>
        {(bookings) =>
          bookings.length === 0 ? (
            <p>{searchParams.size > 0 ? 'No booking matches these filters.' : 'No bookings yet. New ones appear here.'}</p>
          ) : (
            <>
              <div className="table-head">
                <p>{count(bookings.length, 'booking')}, newest first</p>
                <button type="button" className="button quiet" onClick={() => exportBookings(bookings)}>
                  Export as CSV
                </button>
              </div>
              <BookingsTable
                bookings={bookings}
                onEdit={(booking) => setOpen({ Form: EditDialog, booking })}
                onDelete={(booking) => setOpen({ Form: DeleteDialog, booking })}
              />
            </>
          )
        }
      </Loaded>
      {open && <open.Form booking={open.booking} onClose={close} onSaved={closeAndReload} onDeleted={closeAndReload} />}
    </>
  );
}
