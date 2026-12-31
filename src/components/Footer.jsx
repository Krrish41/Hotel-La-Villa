import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="site-footer">
      <span>Hotel La Villa, a student project about a made-up hotel</span>
      <a href="https://github.com/Krrish41/Hotel-La-Villa">Source code</a>
      <Link to="/aboutus">Photo credits</Link>
    </footer>
  );
}
