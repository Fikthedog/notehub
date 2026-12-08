export type PracticeProblemStatus = 'draft' | 'approved' | 'rejected';
export type PracticeProblem = {
  id: string;
  classroomId: string;
  lessonId: string;
  teacherUid: string;
  question: string;
  answer: string;
  explanation: string;
  sourceEvidence?: string;
  difficulty: 'easy' | 'medium' | 'hard';
  status: PracticeProblemStatus;
  provider: 'openai' | 'anthropic';
  sourceLessonId: string;
  createdAt: string;
  updatedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
};

const clean = (value: unknown, max: number) => typeof value === 'string' ? value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, max) : '';
const validDifficulty = (value: unknown): value is PracticeProblem['difficulty'] => value === 'easy' || value === 'medium' || value === 'hard';
const hasConcreteMath = (question: string) => /(?:\d|=|[∫√]|[+\-*/^]|\b(?:sin|cos|tan|ln|log)\s*\()/i.test(question);

export function sanitizePracticeProblem(value: unknown, lessonId: string): Pick<PracticeProblem, 'question' | 'answer' | 'explanation' | 'difficulty' | 'sourceEvidence'> | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const question = clean(record.question, 2000);
  const answer = clean(record.answer, 2000);
  const explanation = clean(record.explanation, 3000);
  const sourceEvidence = clean(record.sourceEvidence, 800);
  const difficulty = record.difficulty;
  if (!question || !answer || !explanation || !validDifficulty(difficulty)) return null;
  return {question, answer, explanation, difficulty, ...(sourceEvidence ? {sourceEvidence} : {})};
}

export function sanitizeGeneratedProblems(value: unknown, lessonId: string) {
  const values = Array.isArray(value) ? value : value && typeof value === 'object' && Array.isArray((value as {problems?: unknown}).problems) ? (value as {problems: unknown[]}).problems : [];
  return values.slice(0, 5).map(problem => sanitizePracticeProblem(problem, lessonId)).filter((problem): problem is NonNullable<typeof problem> => problem !== null && Boolean(problem.sourceEvidence) && hasConcreteMath(problem.question));
}

export function publicPracticeProblem(problem: PracticeProblem) {
  return {id: problem.id, lessonId: problem.lessonId, question: problem.question, difficulty: problem.difficulty, status: problem.status, createdAt: problem.createdAt};
}
