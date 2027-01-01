import { useState } from 'react';
import { resetDemoData } from '../api.js';
import Dialog from './Dialog.jsx';

export default function DemoNote() {
  const [asking, setAsking] = useState(false);
  const reset = () => {
    resetDemoData();
    window.location.reload();
  };

  return (
    <>
      <span>Demo: the hotel doesn’t exist, and bookings stay in this browser.</span>
      <button type="button" className="link" onClick={() => setAsking(true)}>
        Reset demo data
      </button>
      {asking && (
        <Dialog title="Reset the demo data?" onClose={() => setAsking(false)}>
          <p>Your bookings, changes and feedback in this browser are replaced by the sample data.</p>
          <div className="actions">
            <button type="button" className="button" onClick={reset}>
              Reset demo data
            </button>
            <button type="button" className="button quiet" onClick={() => setAsking(false)}>
              Keep my data
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
