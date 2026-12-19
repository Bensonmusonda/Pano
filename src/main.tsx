import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { registerLocalIcons } from './lib/icons';
import './index.css';

registerLocalIcons();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service worker registration is non-blocking
    });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
