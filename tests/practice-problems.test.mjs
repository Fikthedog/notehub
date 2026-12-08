import test from 'node:test';
import assert from 'node:assert/strict';
import {publicPracticeProblem, sanitizeGeneratedProblems, sanitizePracticeProblem} from '../lib/practice-problems.ts';

test('AI output is bounded, sanitized, and normalized into practice problems', () => {
  const result = sanitizeGeneratedProblems({problems: [
    {question: '  Find the derivative of f(x)=x².\u0000', answer: '2x', explanation: 'Use the power rule.', sourceEvidence: 'Board photo 1: f(x)=x².', difficulty: 'easy'},
    {question: '', answer: 'bad', explanation: 'bad', sourceEvidence: 'missing', difficulty: 'hard'},
  ]}, 'lesson-1');
  assert.equal(result.length, 1);
  assert.equal(result[0].question, 'Find the derivative of f(x)=x².');
  assert.equal(result[0].sourceEvidence, 'Board photo 1: f(x)=x².');
});

test('malformed or unsupported AI problem fields are rejected', () => {
  assert.equal(sanitizePracticeProblem({question: 'Q', answer: 'A', explanation: 'E', difficulty: 'impossible'}, 'lesson-1'), null);
  assert.equal(sanitizePracticeProblem({question: 'Q', answer: 'A'}, 'lesson-1'), null);
  assert.equal(sanitizeGeneratedProblems({problems: [{question: 'Q', answer: 'A', explanation: 'E', difficulty: 'easy'}]}, 'lesson-1').length, 0);
  assert.equal(sanitizeGeneratedProblems({problems: [{question: 'Explain the central idea.', answer: 'A', explanation: 'E', sourceEvidence: 'Board photo 1', difficulty: 'easy'}]}, 'lesson-1').length, 0);
});

test('student-safe output never includes answers or teacher ownership', () => {
  const problem = {id: 'p', classroomId: 'c', lessonId: 'l', teacherUid: 'teacher', question: 'Q', answer: 'A', explanation: 'E', difficulty: 'medium', status: 'approved', provider: 'openai', sourceLessonId: 'l', createdAt: 'now', updatedAt: 'now'};
  const student = publicPracticeProblem(problem);
  assert.deepEqual(student, {id: 'p', lessonId: 'l', question: 'Q', difficulty: 'medium', status: 'approved', createdAt: 'now'});
  assert.equal('answer' in student, false);
  assert.equal('teacherUid' in student, false);
});
