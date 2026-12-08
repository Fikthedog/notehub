import {randomUUID} from 'node:crypto';
import {firestore} from '@/lib/firebase-admin';
import {generatePracticeProblems, type GenerationProvider} from '@/lib/ai';
import {publicPracticeProblem, type PracticeProblem} from '@/lib/practice-problems';
import {classroomForLesson} from '@/lib/classroom-policy';
import {failure, sameOrigin, teacher, viewerAccess} from '@/lib/server';
import {validId} from '@/lib/security';

export const runtime = 'nodejs';
const generationWindows = new Map<string, {count: number; resetAt: number}>();
const GENERATION_LIMIT = 5;
const GENERATION_WINDOW_MS = 60 * 60 * 1000;

function withinGenerationLimit(teacherUid: string, lessonId: string) {
  const key = `${teacherUid}:${lessonId}`;
  const now = Date.now();
  const previous = generationWindows.get(key);
  if (!previous || previous.resetAt <= now) {
    generationWindows.set(key, {count: 1, resetAt: now + GENERATION_WINDOW_MS});
    return true;
  }
  if (previous.count >= GENERATION_LIMIT) return false;
  previous.count += 1;
  return true;
}

export async function GET(_req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  if (!validId(id)) return Response.json({error: 'Invalid lesson.'}, {status: 400});
  try {
    const lesson = await firestore().collection('lessons').doc(id).get();
    if (!lesson.exists) return Response.json({error: 'Lesson not found.'}, {status: 404});
    const classroomId = classroomForLesson(lesson.data()?.classroomId);
    const access = await viewerAccess(classroomId);
    if (!access.authorized) return Response.json({error: 'You do not have access to this lesson.'}, {status: 401});
    const isTeacher = Boolean(access.teacher);
    const snapshot = await firestore().collection('practiceProblems').where('lessonId', '==', id).get();
    const problems = snapshot.docs.map(doc => ({id: doc.id, ...doc.data()} as PracticeProblem)).filter(problem => isTeacher || problem.status === 'approved').map(problem => isTeacher ? problem : publicPracticeProblem(problem));
    return Response.json({problems}, {headers: {'Cache-Control': 'no-store'}});
  } catch (error) { return failure(error); }
}

export async function POST(req: Request, {params}: {params: Promise<{id: string}>}) {
  if (!sameOrigin(req)) return Response.json({error: 'Request not allowed.'}, {status: 403});
  const user = await teacher();
  if (!user) return Response.json({error: 'Please sign in as the teacher.'}, {status: 401});
  const {id} = await params;
  if (!validId(id)) return Response.json({error: 'Invalid lesson.'}, {status: 400});
  if (!withinGenerationLimit(user.uid, id)) return Response.json({error: 'Generation limit reached for this lesson. Please try again later.'}, {status: 429});
  try {
    const body = await req.json().catch(() => ({})) as {provider?: unknown};
    if (body.provider !== undefined && body.provider !== 'openai' && body.provider !== 'anthropic') return Response.json({error: 'Choose OpenAI or Claude.'}, {status: 400});
    const provider: GenerationProvider = body.provider === 'anthropic' ? 'anthropic' : 'openai';
    const lesson = await firestore().collection('lessons').doc(id).get();
    const storedLesson = lesson.data() || {};
    if (!lesson.exists || (storedLesson.teacher_uid && storedLesson.teacher_uid !== user.uid)) return Response.json({error: 'Lesson not found.'}, {status: 404});
    const data = storedLesson;
    const classroomId = classroomForLesson(data.classroomId);
    const generated = await generatePracticeProblems(provider, {id, title: String(data.title || ''), curriculumLesson: data.curriculumLesson, description: String(data.description || ''), keyIdeas: String(data.keyIdeas || ''), images: Array.isArray(data.images) ? data.images.filter((image): image is string => typeof image === 'string').slice(0, 8) : []});
    const db = firestore();
    const now = new Date().toISOString();
    const batch = db.batch();
    const problems = generated.map(problem => {
      const problemId = randomUUID();
      const value: PracticeProblem = {id: problemId, classroomId, lessonId: id, teacherUid: user.uid, ...problem, status: 'draft', provider, sourceLessonId: id, createdAt: now, updatedAt: now};
      batch.set(db.collection('practiceProblems').doc(problemId), value);
      return value;
    });
    await batch.commit();
    return Response.json({problems}, {status: 201, headers: {'Cache-Control': 'no-store'}});
  } catch (error) { return Response.json({error: error instanceof Error ? error.message : 'Could not generate practice problems.'}, {status: 400}); }
}
