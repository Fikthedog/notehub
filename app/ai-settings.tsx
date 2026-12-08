'use client';

import {Check, KeyRound, Link2Off} from 'lucide-react';
import {useEffect, useState} from 'react';
import {translate, type Locale, type TranslationKey} from '@/lib/i18n';

type Provider = 'openai' | 'anthropic';
type Status = {configured: boolean; model: string};

export default function AISettings({locale, notify}: {locale: Locale; notify: (message: string) => void}) {
  const [status, setStatus] = useState<Record<Provider, Status> | null>(null);
  const [provider, setProvider] = useState<Provider>('openai');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const tr = (key: TranslationKey, values?: Record<string, string | number>) => translate(locale, key, values);

  async function load() {
    try { const response = await fetch('/api/ai-config'); const data = await response.json(); if (response.ok) { setStatus(data.providers); setModel(data.providers?.[provider]?.model || ''); } } catch {}
  }
  useEffect(() => { load(); }, []);
  useEffect(() => { setModel(status?.[provider]?.model || ''); }, [provider, status]);

  async function save() {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/ai-config', {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({provider, apiKey, model})});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || tr('aiConnectionSaveError'));
      setStatus(data.providers); setApiKey(''); notify(tr('aiConnectionSaved'));
    } catch (saveError) { setError((saveError as Error).message); }
    finally { setBusy(false); }
  }
  async function disconnect() {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/ai-config', {method: 'DELETE', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({provider})});
      const data = await response.json(); if (!response.ok) throw new Error(data.error || tr('aiConnectionSaveError')); setStatus(data.providers); notify(tr('aiConnectionRemoved'));
    } catch (removeError) { setError((removeError as Error).message); }
    finally { setBusy(false); }
  }
  const current = status?.[provider];
  return <section className="teacher-panel ai-settings-panel" aria-labelledby="ai-settings-title">
    <div className="teacher-panel-heading"><span className="teacher-panel-icon"><KeyRound size={21}/></span><div><span className="eyebrow">{tr('aiTools')}</span><h2 id="ai-settings-title">{tr('aiConnections')}</h2><p>{tr('aiConnectionsHelp')}</p></div></div>
    <div className="ai-settings-form">
      <label>{tr('aiProvider')}<select value={provider} onChange={event => setProvider(event.target.value as Provider)}><option value="openai">OpenAI</option><option value="anthropic">Claude</option></select></label>
      <label>{tr('aiApiKey')}<input type="password" value={apiKey} onChange={event => setApiKey(event.target.value)} placeholder={current?.configured ? tr('aiKeyConfigured') : tr('aiKeyPlaceholder')} autoComplete="new-password" spellCheck={false}/></label>
      <label>{tr('aiModel')}<input value={model} onChange={event => setModel(event.target.value)} placeholder={provider === 'openai' ? 'gpt-4.1-mini' : 'claude-sonnet-4-5'}/></label>
      <div className="ai-settings-actions"><button className="primary-button" onClick={save} disabled={busy || !apiKey.trim()}>{busy ? tr('saving') : tr('connectAi')}<Check size={16}/></button>{current?.configured && <button className="secondary-button" onClick={disconnect} disabled={busy}><Link2Off size={16}/>{tr('disconnectAi')}</button>}</div>
      {current?.configured && <p className="ai-configured"><Check size={15}/>{tr('aiConfiguredAs', {model: current.model})}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  </section>;
}
