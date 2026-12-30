import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource-variable/onest';
import App from './App';
import './styles.css';

registerSW({ immediate: true });
// Prosimy przeglądarkę, żeby nie czyściła historii nawyków przy braku miejsca.
void navigator.storage?.persist?.();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
