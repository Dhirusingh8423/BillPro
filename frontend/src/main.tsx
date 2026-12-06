import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { applyThemeClass, useThemeStore } from '@/design-system/theme';
import '@/styles/billpro.css';
import App from './App';

applyThemeClass(useThemeStore.getState().mode);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js');
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
