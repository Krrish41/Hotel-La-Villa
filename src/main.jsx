import '@fontsource/hind/400.css';
import '@fontsource/hind/600.css';
import '@fontsource/rozha-one/400.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App.jsx';
import './styles.css';

// GitHub Pages can't send /booking to index.html, so the route sits behind the #.
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>
);
