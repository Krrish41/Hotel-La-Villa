import '@fontsource/hind/400.css';
import '@fontsource/hind/600.css';
import '@fontsource/rozha-one/400.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App.jsx';
import './styles.css';

// The pages sit behind the #. An address without it, such as /booking, leads to the same page.
if (!['/', '/index.html'].includes(location.pathname)) history.replaceState(null, '', `/#${location.pathname}${location.search}`);
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>
);
