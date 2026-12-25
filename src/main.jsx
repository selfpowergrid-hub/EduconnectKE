import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { AuthProvider } from './contexts/AuthContext.jsx'

// Whoever opens the app signs in, so forget who was signed in last. But all tabs share
// that one sign-in: when a menu link is opened in a new tab, forgetting it would also sign
// out the tab it was pressed in, which would then stop saving without a word.
const arrival = performance.getEntriesByType('navigation')[0];
const openedFromTheApp = arrival?.type === 'navigate' && document.referrer.startsWith(`${window.location.origin}/`);
if (!openedFromTheApp) {
  Object.keys(localStorage)
    .filter(key => key.startsWith('sb-'))
    .forEach(key => localStorage.removeItem(key));
}

// Register the service worker so the app is installable as a desktop/mobile
// app. Kept minimal (network-first) so deploys are never served stale.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => { /* non-fatal */ });
  });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>,
)
