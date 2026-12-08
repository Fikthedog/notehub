'use client';

import {Check, Edit3, Sparkles, Trash2, X} from 'lucide-react';
import {useEffect, useState} from 'react';
import {translate, type Locale, type TranslationKey} from '@/lib/i18n';
import type {Lesson} from '@/lib/lessons';
import type {PracticeProblem} from '@/lib/practice-problems';

type GenerationProvider = 'openai' | 'anthropic';

export default function PracticeProblemManager({lesson, locale, notify}: {lesson: Lesson; locale: Locale; notify: (message: string) => void}) {
  const [provider, setProvider] = useState<GenerationProvider>('openai');
  const [problems, setProblems] = useState<PracticeProblem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const tr = (key: TranslationKey, values?: Record<string, string | number>) => translate(locale, key, values);
  useEffect(() => {
    let active = true;
    fetch(`/api/lessons/${encodeURIComponent(lesson.id)}/practice-problems`)
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (active && Array.isArray(data?.problems)) setProblems(data.problems); })
      .catch(() => {});
    return () => { active = false; };
  }, [lesson.id]);
  async function generate() {
    setBusy(true); setError('');
    try { const response = await fetch(`/api/lessons/${encodeURIComponent(lesson.id)}/practice-problems`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({provider})}); const data = await response.json(); if (!response.ok) throw new Error(data.error || tr('practiceGenerationError')); setProblems(data.problems || []); notify(tr('practiceDraftsCreated')); }
    catch (generateError) { setError((generateError as Error).message); }
    finally { setBusy(false); }
  }
  async function update(problem: PracticeProblem, patch: Record<string, unknown>) {
    try { const response = await fetch(`/api/practice-problems/${encodeURIComponent(problem.id)}`, {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(patch)}); const data = await response.json(); if (!response.ok) throw new Error(data.error || tr('practiceUpdateError')); setProblems(current => current.map(item => item.id === problem.id ? data : item)); }
    catch (updateError) { setError((updateError as Error).message); }
  }
  async function edit(problem: PracticeProblem) {
    const question = window.prompt(tr('editPractice'), problem.question);
    if (question === null || question.trim() === problem.question) return;
    await update(problem, {question: question.trim()});
  }
  async function remove(problem: PracticeProblem) {
    try {
      const response = await fetch(`/api/practice-problems/${encodeURIComponent(problem.id)}`, {method: 'DELETE'});
      if (!response.ok) { const data = await response.json().catch(() => ({})); throw new Error(data.error || tr('practiceUpdateError')); }
      setProblems(current => current.filter(item => item.id !== problem.id));
    } catch (removeError) { setError((removeError as Error).message); }
  }
  return <div className="practice-manager">
    <div className="practice-manager-heading"><span><Sparkles size={15}/>{tr('practiceProblems')}</span><div><select value={provider} onChange={event => setProvider(event.target.value as GenerationProvider)} aria-label={tr('aiProvider')}><option value="openai">OpenAI</option><option value="anthropic">Claude</option></select><button className="secondary-button compact" onClick={generate} disabled={busy}>{busy ? tr('generatingPractice') : tr('generatePractice')}<Sparkles size={14}/></button></div></div>
    {problems.length > 0 && <div className="practice-draft-list">{problems.map(problem => <article key={problem.id}><div><span className="practice-status">{problem.status}</span><strong>{problem.question}</strong><small>{problem.difficulty}</small>{problem.sourceEvidence && <small className="practice-source">{problem.sourceEvidence}</small>}</div><div className="practice-actions"><button className="icon-button" onClick={() => update(problem, {status: 'approved'})} aria-label={tr('approvePractice')}><Check size={15}/></button><button className="icon-button" onClick={() => update(problem, {status: 'rejected'})} aria-label={tr('rejectPractice')}><X size={15}/></button><button className="icon-button" onClick={() => edit(problem)} aria-label={tr('editPractice')}><Edit3 size={15}/></button><button className="icon-button" onClick={() => remove(problem)} aria-label={tr('deletePractice')}><Trash2 size={15}/></button></div></article>)}</div>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </div>;
}
