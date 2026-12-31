import { useState } from 'react';
import { resetDemoData } from '../api.js';
import Dialog from './Dialog.jsx';

export default function DemoBar() {
  const [asking, setAsking] = useState(false);
  const reset = () => {
    resetDemoData();
    window.location.reload();
  };

  return (
    <div className="demo-bar">
      <p>
        Demo without a server. The hotel doesn’t exist, and what you book is saved only in this browser.{' '}
        <button type="button" className="link" onClick={() => setAsking(true)}>
          Reset demo data
        </button>
      </p>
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
    </div>
  );
}
