import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Input, Select } from '../components/ui/Field';
import { PageHeader, Section } from '../components/ui/PageHeader';
import { Notice } from '../components/ui/States';
import { Tabs } from '../components/ui/Tabs';
import { usePageContext } from '../context/AssistantContext';
import { useAuth } from '../context/AuthContext';
import { backendLabel, dataLabel, useConnection } from '../context/ConnectionContext';
import { usePreferences } from '../context/PreferencesContext';
import { useToast } from '../context/ToastContext';
import { errorMessage } from '../services';
import { LIMITS, MARKETS, TIMEFRAMES } from '../utils/constants';

const TABS = [
  { id: 'preferences', label: 'Preferences' },
  { id: 'data', label: 'Data' },
  { id: 'ai', label: 'AI' },
  { id: 'profile', label: 'Profile' },
  { id: 'account', label: 'Account' },
];

export default function SettingsPage() {
  const [tab, setTab] = useState('preferences');
  const { prefs, update } = usePreferences();
  const { user, logout } = useAuth();
  const conn = useConnection();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [capital, setCapital] = useState(String(prefs.defaultCapital));
  usePageContext('settings');

  const capitalNum = Number(capital);
  const capitalError = capital === '' || !(capitalNum >= LIMITS.capital.min && capitalNum <= LIMITS.capital.max) ? `Enter an amount from ${LIMITS.capital.min} to ${LIMITS.capital.max}.` : undefined;

  const save = (patch: Parameters<typeof update>[0]) => {
    if (!update(patch)) notify('This browser blocked saving preferences. They apply until you reload.', 'error');
    else notify('Preference saved in this browser.', 'success');
  };

  return (
    <div>
      <PageHeader title="Settings" />
      <Tabs tabs={TABS} value={tab} onChange={setTab} idPrefix="settings" label="Settings sections">
        {tab === 'preferences' && (
          <Section title="Preferences" description="Stored in this browser only. They do not sync across devices or browsers, and clearing site data removes them.">
            <div className="space-y-4 p-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Select label="Theme" value={prefs.theme} onChange={(e) => save({ theme: e.target.value as typeof prefs.theme })} hint="Applies immediately and is remembered in this browser.">
                  <option value="light">Light</option><option value="dark">Dark</option>
                </Select>
                <Select label="Number formatting" value={prefs.locale} onChange={(e) => save({ locale: e.target.value as typeof prefs.locale })} hint="Controls digit grouping, for example 1,234,567.89 or 12,34,567.89.">
                  <option value="en-US">1,234,567.89</option><option value="en-IN">12,34,567.89</option>
                </Select>
                <Select label="Default market" value={prefs.defaultMarket} onChange={(e) => save({ defaultMarket: e.target.value })}>{MARKETS.map((m) => <option key={m} value={m}>{m}</option>)}</Select>
                <Select label="Default timeframe" value={prefs.defaultTimeframe} onChange={(e) => save({ defaultTimeframe: e.target.value })}>{TIMEFRAMES.map((t) => <option key={t} value={t}>{t}</option>)}</Select>
                <div>
                  <Input label="Default initial capital" type="number" value={capital} onChange={(e) => setCapital(e.target.value)} error={capitalError} />
                  <Button className="mt-2" size="sm" disabled={Boolean(capitalError)} onClick={() => save({ defaultCapital: capitalNum })}>Save capital</Button>
                </div>
              </div>
            </div>
          </Section>
        )}
        {tab === 'data' && (
          <Section title="Market data provider" description="Provider credentials are never shown or entered in the browser. Configure them on the backend.">
            <dl className="grid gap-3 p-4 text-sm sm:grid-cols-3">
              <div><dt className="text-xs text-ink-2">Environment</dt><dd className="font-medium">{conn.mode === 'demo' ? 'Demo (synthetic data)' : 'API'}</dd></div>
              <div><dt className="text-xs text-ink-2">Provider</dt><dd className="font-medium">{conn.data?.provider ?? 'Not available'}</dd></div>
              <div><dt className="text-xs text-ink-2">Status</dt><dd className="font-medium">{dataLabel(conn)}</dd></div>
            </dl>
          </Section>
        )}
        {tab === 'ai' && (
          <Section title="AlgoLab Assistant" description="What the assistant can and cannot do.">
            <div className="space-y-3 p-4 text-sm">
              <p>Connection: {conn.mode === 'demo' ? 'Demo mode. Replies are canned examples, not from a live model.' : backendLabel(conn)}</p>
              <ul className="list-disc space-y-1 pl-5 text-ink-2">
                <li>It explains rules, metrics, and validation errors, and can propose a strategy draft.</li>
                <li>It cannot approve a strategy, start a backtest, or change saved strategies.</li>
                <li>It does not calculate official backtest results. The simulation engine does.</li>
                <li>It does not predict prices or promise returns.</li>
                <li>Model credentials stay on the server and are never exposed to the browser.</li>
              </ul>
            </div>
          </Section>
        )}
        {tab === 'profile' && (
          <Section title="Profile">
            <div className="space-y-3 p-4 text-sm">
              <p>Signed in as: <span className="font-medium">{user?.email ?? 'Not available'}</span></p>
              <Notice>Editing profile details requires a user-profile API, which is not connected. This page does not show editable fields it cannot save.</Notice>
            </div>
          </Section>
        )}
        {tab === 'account' && (
          <Section title="Account">
            <div className="space-y-3 p-4">
              <Button icon={<LogOut className="h-4 w-4" aria-hidden />} onClick={async () => { try { await logout(); navigate('/login'); } catch (e) { notify(errorMessage(e), 'error'); } }}>Sign out</Button>
              <p className="text-sm text-ink-2">Signed in with Google. Account deletion is not available in this version.</p>
            </div>
          </Section>
        )}
      </Tabs>
    </div>
  );
}
