import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource-variable/onest';
import App, { type View } from './App';
import './styles.css';

registerSW({ immediate: true });
// Prosimy przeglądarkę, żeby nie czyściła historii nawyków przy braku miejsca.
void navigator.storage?.persist?.();

let view: View | undefined;
const keep = (v: View) => {
  view = v;
};
const hot = window.claude?.hot;
hot?.snapshot(() => ({ ...view }));

const start = (restored?: Partial<View>) =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App restored={restored} keep={keep} />
    </StrictMode>,
  );
if (hot?.ready) hot.ready(start);
else start(hot?.data);
