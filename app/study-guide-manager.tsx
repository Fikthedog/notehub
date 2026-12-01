'use client';

import {Download, FileText, Trash2, UploadCloud} from 'lucide-react';
import {useState, type ChangeEvent} from 'react';
import {calculusUnits} from '@/lib/curriculum.mjs';
import {translate, type Locale, type TranslationKey} from '@/lib/i18n';
import {
  MAX_STUDY_GUIDE_BYTES, STUDY_GUIDE_TARGETS, type StudyGuide, type StudyGuideTarget,
} from '@/lib/study-guide-policy';
import type {Classroom} from '@/lib/classroom-policy';

const fileSize = (bytes: number, locale: Locale) => new Intl.NumberFormat(locale === 'es' ? 'es-US' : 'en-US', {style: 'unit', unit: 'megabyte', maximumFractionDigits: 1}).format(bytes / 1_000_000);

export default function StudyGuideManager({classroom, guides, locale, notify, onChange}: {
  classroom: Classroom;
  guides: StudyGuide[];
  locale: Locale;
  notify: (message: string) => void;
  onChange: (guides: StudyGuide[]) => void;
}) {
  const [busyTarget, setBusyTarget] = useState<StudyGuideTarget | ''>('');
  const [confirmRemove, setConfirmRemove] = useState<StudyGuideTarget | ''>('');
  const [error, setError] = useState('');
  const tr = (key: TranslationKey, values?: Record<string, string | number>) => translate(locale, key, values);

  const labelFor = (target: StudyGuideTarget) => {
    if (target === 'final') return tr('finalStudyGuide');
    const unit = calculusUnits.find(item => item.id === target)!;
    return `${tr('unit')} ${unit.number} · ${unit.title}`;
  };

  async function upload(target: StudyGuideTarget, event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setError('');
    if (file.type !== 'application/pdf' || !file.name.toLowerCase().endsWith('.pdf') || file.size < 1 || file.size > MAX_STUDY_GUIDE_BYTES) {
      setError(tr('studyGuideFileError'));
      return;
    }
    setBusyTarget(target);
    try {
      const form = new FormData();
      form.set('file', file);
      form.set('classroomId', classroom.id);
      form.set('target', target);
      const response = await fetch('/api/study-guides', {method: 'POST', body: form});
      const data = await response.json();
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : tr('studyGuideUploadError'));
      const guide = data as StudyGuide;
      onChange([...guides.filter(item => item.id !== guide.id), guide]);
      notify(tr('studyGuideUploaded', {destination: labelFor(target)}));
    } catch (uploadError) { setError((uploadError as Error).message); }
    finally { setBusyTarget(''); }
  }

  async function remove(guide: StudyGuide) {
    setBusyTarget(guide.target);
    setError('');
    try {
      const response = await fetch(`/api/study-guides/${encodeURIComponent(guide.id)}`, {method: 'DELETE'});
      const data = await response.json();
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : tr('studyGuideRemoveError'));
      onChange(guides.filter(item => item.id !== guide.id));
      setConfirmRemove('');
      notify(tr('studyGuideRemoved', {destination: labelFor(guide.target)}));
    } catch (removeError) { setError((removeError as Error).message); }
    finally { setBusyTarget(''); }
  }

  return <section className="teacher-panel study-guide-manager" aria-labelledby="study-guide-manager-title">
    <div className="teacher-panel-heading"><span className="teacher-panel-icon"><FileText size={21}/></span><div><span className="eyebrow">{classroom.name}</span><h2 id="study-guide-manager-title">{tr('studyGuideManager')}</h2><p>{tr('studyGuideManagerHelp')}</p></div><span className="published-count">{String(guides.length).padStart(2, '0')}</span></div>
    <div className="study-guide-manager-grid">
      {STUDY_GUIDE_TARGETS.map(target => {
        const guide = guides.find(item => item.target === target);
        const activeBusy = busyTarget === target;
        const locked = Boolean(busyTarget);
        return <article className={target === 'final' ? 'study-guide-admin-card final' : 'study-guide-admin-card'} key={target}>
          <span className="study-guide-icon"><FileText size={18}/></span>
          <div className="study-guide-admin-copy"><strong>{labelFor(target)}</strong>{guide ? <><span>{guide.filename}</span><small>{fileSize(guide.size, locale)}</small></> : <small>{tr('noStudyGuideUploaded')}</small>}</div>
          <div className="study-guide-admin-actions">
            {guide && <a className="icon-button" href={`/api/study-guides/${encodeURIComponent(guide.id)}/download`} aria-label={tr('downloadStudyGuide', {destination: labelFor(target)})}><Download size={16}/></a>}
            <label className={locked ? 'secondary-button guide-upload disabled' : 'secondary-button guide-upload'}><UploadCloud size={15}/>{activeBusy ? tr('uploadingStudyGuide') : guide ? tr('replaceStudyGuide') : tr('uploadStudyGuide')}<input type="file" accept="application/pdf,.pdf" disabled={locked} onChange={event => upload(target, event)} aria-label={`${guide ? tr('replaceStudyGuide') : tr('uploadStudyGuide')}: ${labelFor(target)}`}/></label>
            {guide && (confirmRemove === target ? <span className="guide-remove-confirm"><button className="delete-button" disabled={locked} onClick={() => remove(guide)}>{tr('confirmRemoveGuide')}</button><button className="secondary-button compact" disabled={locked} onClick={() => setConfirmRemove('')}>{tr('keepGuide')}</button></span> : <button className="icon-button guide-delete" disabled={locked} onClick={() => setConfirmRemove(target)} aria-label={tr('removeStudyGuide', {destination: labelFor(target)})}><Trash2 size={15}/></button>)}
          </div>
        </article>;
      })}
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}
  </section>;
}
