import React from 'react';
import { DEMO_MODE } from './api';
import { resetDemoData } from './demoServer';

const style = {
  position: 'fixed',
  left: 12,
  bottom: 12,
  zIndex: 9999,
  maxWidth: 'calc(100vw - 24px)',
  padding: '6px 10px',
  borderRadius: 6,
  background: 'rgba(53, 34, 8, 0.92)',
  color: '#E1BB80',
  font: '12px/1.4 system-ui, sans-serif',
  boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
};

const linkButton = {
  marginLeft: 8,
  padding: 0,
  background: 'none',
  border: 'none',
  color: '#fff',
  textDecoration: 'underline',
  cursor: 'pointer',
  font: 'inherit',
};

// Small banner shown only in DEMO MODE (no REACT_APP_API_URL configured).
const DemoBanner = () => {
  if (!DEMO_MODE) return null;
  const handleReset = () => {
    if (window.confirm('Reset all demo bookings and feedback to the sample data?')) {
      resetDemoData();
      window.location.reload();
    }
  };
  return (
    <div style={style} role="status" data-testid="demo-banner">
      Demo mode: data is stored in your browser
      <button type="button" style={linkButton} onClick={handleReset}>Reset demo data</button>
    </div>
  );
};

export default DemoBanner;
