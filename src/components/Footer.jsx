import { Link } from 'react-router-dom';
import { DEMO_MODE } from '../api.js';
import DemoNote from './DemoNote.jsx';

export default function Footer() {
  return (
    <footer className="site-footer">
      {DEMO_MODE && <DemoNote />}
      <a href="https://github.com/Krrish41/Hotel-La-Villa">Source code</a>
      <Link to="/aboutus">Picture credits</Link>
    </footer>
  );
}
