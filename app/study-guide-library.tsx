'use client';

import {Download, FileText} from 'lucide-react';
import {calculusUnits} from '@/lib/curriculum.mjs';
import {translate, type Locale, type TranslationKey} from '@/lib/i18n';
import {STUDY_GUIDE_TARGETS, type StudyGuide, type StudyGuideTarget} from '@/lib/study-guide-policy';

export default function StudyGuideLibrary({guides, locale}: {guides: StudyGuide[]; locale: Locale}) {
  const tr = (key: TranslationKey, values?: Record<string, string | number>) => translate(locale, key, values);
  const labelFor = (target: StudyGuideTarget) => {
    if (target === 'final') return tr('finalStudyGuide');
    const unit = calculusUnits.find(item => item.id === target)!;
    return `${tr('unit')} ${unit.number}`;
  };

  return <section className="study-guide-library" aria-labelledby="student-study-guides-title">
    <div className="study-guide-library-heading"><div><span className="eyebrow">{tr('reviewResources')}</span><h2 id="student-study-guides-title">{tr('studyGuides')}</h2><p>{tr('studyGuidesHelp')}</p></div><span className="guide-count">{guides.length} / {STUDY_GUIDE_TARGETS.length}</span></div>
    <div className="student-guide-grid">{STUDY_GUIDE_TARGETS.map(target => {
      const guide = guides.find(item => item.target === target);
      return <article className={target === 'final' ? 'student-guide-card final' : 'student-guide-card'} key={target}>
        <span className="study-guide-icon"><FileText size={17}/></span>
        <div><strong>{labelFor(target)}</strong><small>{guide ? guide.filename : tr('comingSoon')}</small></div>
        {guide ? <a href={`/api/study-guides/${encodeURIComponent(guide.id)}/download`} aria-label={tr('downloadStudyGuide', {destination: labelFor(target)})}><Download size={16}/><span>{tr('download')}</span></a> : <span className="guide-unavailable">{tr('notAvailable')}</span>}
      </article>;
    })}</div>
  </section>;
}
