'use client';
import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_SETTINGS, Settings, sanitizeSettings } from '../lib/settings';
import { HistoryRecord, addRecord, deleteRecord, sanitizeHistory } from '../lib/history';
import { KEYS, readJson, writeJson } from '../lib/storage';
import { usePrices, useServiceWorker } from './hooks';
import { Icons } from './ui';
import CalculatorView from './CalculatorView';
import SettingsView from './SettingsView';
import HistoryView from './HistoryView';
import CompareView from './CompareView';

type View = 'calc' | 'history' | 'settings' | 'compare';

function viewFromHash(): View {
  if (typeof location === 'undefined') return 'calc';
  const h = location.hash.replace('#', '');
  return h === 'history' || h === 'settings' || h === 'compare' ? h : 'calc';
}

const TITLES: Record<Exclude<View, 'calc'>, string> = {
  history: 'تاریخچه محاسبات', settings: 'تنظیمات', compare: 'مقایسه پیشنهاد فروشنده‌ها',
};

export default function App() {
  const [view, setView] = useState<View>('calc');
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const prices = usePrices();
  const sw = useServiceWorker();

  useEffect(() => {
    setSettings(sanitizeSettings(readJson<unknown>(KEYS.settings)));
    setHistory(sanitizeHistory(readJson<unknown>(KEYS.history)));
    setView(viewFromHash());
    setLoaded(true);
    const onHash = () => setView(viewFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const go = useCallback((v: View) => {
    if (v === 'calc') {
      if (location.hash) location.hash = '';
      setView('calc');
    } else {
      location.hash = `#${v}`;
    }
    window.scrollTo(0, 0);
  }, []);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = sanitizeSettings({ ...prev, ...patch });
      writeJson(KEYS.settings, next);
      return next;
    });
  }, []);

  const resetSettings = useCallback(() => {
    writeJson(KEYS.settings, DEFAULT_SETTINGS);
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const pushHistory = useCallback((rec: HistoryRecord) => {
    setHistory((prev) => {
      const next = addRecord(prev, rec);
      if (next !== prev) writeJson(KEYS.history, next);
      return next;
    });
  }, []);

  const removeHistory = useCallback((id: string) => {
    setHistory((prev) => {
      const next = deleteRecord(prev, id);
      writeJson(KEYS.history, next);
      return next;
    });
  }, []);

  return (
    <div className="app">
      <header className="topbar">
        {view === 'calc' ? (
          <>
            <div className="brand">زرین<small>ماشین حساب طلا</small></div>
            <div className="actions">
              <button type="button" className="iconbtn" aria-label="تاریخچه" onClick={() => go('history')}>{Icons.history}</button>
              <button type="button" className="iconbtn" aria-label="تنظیمات" onClick={() => go('settings')}>{Icons.settings}</button>
            </div>
          </>
        ) : (
          <>
            <h1 className="viewtitle">{TITLES[view]}</h1>
            <button type="button" className="backbtn" onClick={() => go('calc')}>بازگشت ›</button>
          </>
        )}
      </header>

      {loaded && view === 'calc' && (
        <CalculatorView settings={settings} prices={prices} onSaveHistory={pushHistory} onOpenCompare={() => go('compare')} />
      )}
      {loaded && view === 'settings' && (
        <SettingsView settings={settings} onChange={updateSettings} onReset={resetSettings} />
      )}
      {loaded && view === 'history' && (
        <HistoryView records={history} currency={settings.currency} onDelete={removeHistory} />
      )}
      {loaded && view === 'compare' && <CompareView currency={settings.currency} />}

      {sw.updateReady && (
        <div className="banner" role="status">
          <span>نسخه جدید برنامه آماده است.</span>
          <button type="button" onClick={sw.applyUpdate}>به‌روزرسانی</button>
        </div>
      )}
    </div>
  );
}
