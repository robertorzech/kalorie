import { useState } from 'react';
import { Home } from './components/Home';
import { History } from './components/History';
import { SettingsView } from './components/SettingsView';
import { loadSettings } from './lib/storage';
import type { Settings } from './types';

type Tab = 'today' | 'history' | 'settings';

export default function App() {
  const [tab, setTab] = useState<Tab>('today');
  const [settings, setSettings] = useState<Settings>(loadSettings());

  return (
    <div className="app">
      <div className="screen">
        {tab === 'today' && <Home settings={settings} onGoToSettings={() => setTab('settings')} />}
        {tab === 'history' && <History settings={settings} />}
        {tab === 'settings' && <SettingsView settings={settings} onChange={setSettings} />}
      </div>
      <nav className="bottom-nav">
        <button className={`nav-item ${tab === 'today' ? 'active' : ''}`} onClick={() => setTab('today')}>
          <span className="nav-icon">●</span>
          <span>Dziś</span>
        </button>
        <button className={`nav-item ${tab === 'history' ? 'active' : ''}`} onClick={() => setTab('history')}>
          <span className="nav-icon">▤</span>
          <span>Historia</span>
        </button>
        <button className={`nav-item ${tab === 'settings' ? 'active' : ''}`} onClick={() => setTab('settings')}>
          <span className="nav-icon">⚙</span>
          <span>Ustawienia</span>
        </button>
      </nav>
    </div>
  );
}
