'use client';

import {ChevronDown, Sparkles} from 'lucide-react';
import {useEffect, useState} from 'react';
import {translate, type Locale, type TranslationKey} from '@/lib/i18n';
import type {Lesson} from '@/lib/lessons';
import type {PracticeProblem} from '@/lib/practice-problems';

export default function PracticeProblemSection({lesson, locale}: {lesson: Lesson; locale: Locale}) {
  const [problems, setProblems] = useState<PracticeProblem[]>([]);
  const [revealed, setRevealed] = useState<string[]>([]);
  const tr = (key: TranslationKey, values?: Record<string, string | number>) => translate(locale, key, values);
  useEffect(() => { let active = true; fetch(`/api/lessons/${encodeURIComponent(lesson.id)}/practice-problems`).then(response => response.ok ? response.json() : null).then(data => { if (active && data?.problems) setProblems(data.problems); }).catch(() => {}); return () => { active = false; }; }, [lesson.id]);
  if (!problems.length) return null;
  async function toggle(problem: PracticeProblem) {
    const open = revealed.includes(problem.id);
    if (open) { setRevealed(current => current.filter(id => id !== problem.id)); return; }
    const response = await fetch(`/api/practice-problems/${encodeURIComponent(problem.id)}`);
    if (!response.ok) return;
    const full = await response.json();
    setProblems(current => current.map(item => item.id === problem.id ? {...item, answer: full.answer, explanation: full.explanation} : item));
    setRevealed(current => [...current, problem.id]);
  }
  return <section className="practice-student-section" aria-labelledby="practice-problems-title"><div className="practice-student-heading"><span><Sparkles size={17}/>{tr('practiceProblems')}</span><small>{tr('teacherApprovedPractice')}</small></div><div className="practice-student-list">{problems.map(problem => { const open = revealed.includes(problem.id); return <article key={problem.id}><div className="practice-student-question"><span>{problem.difficulty}</span><p>{problem.question}</p><button className="secondary-button compact" onClick={() => toggle(problem)}>{open ? tr('hideAnswer') : tr('showAnswer')}<ChevronDown size={14}/></button></div>{open && <div className="practice-answer"><strong>{tr('answer')}</strong><p>{problem.answer}</p><strong>{tr('explanation')}</strong><p>{problem.explanation}</p></div>}</article>; })}</div></section>;
}
