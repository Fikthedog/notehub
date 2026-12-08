import {firestore} from '@/lib/firebase-admin';
import {type PracticeProblemStatus, sanitizePracticeProblem, type PracticeProblem} from '@/lib/practice-problems';
import {failure, sameOrigin, teacher} from '@/lib/server';
import {viewerAccess} from '@/lib/server';
import {validId} from '@/lib/security';

export const runtime = 'nodejs';
const isStatus = (value: unknown): value is PracticeProblemStatus => value === 'draft' || value === 'approved' || value === 'rejected';

export async function GET(_req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  if (!validId(id)) return Response.json({error: 'Invalid practice problem.'}, {status: 400});
  try {
    const snapshot = await firestore().collection('practiceProblems').doc(id).get();
    const problem = snapshot.data() as PracticeProblem | undefined;
    if (!snapshot.exists || !problem || problem.status !== 'approved') return Response.json({error: 'Practice problem not found.'}, {status: 404});
    const access = await viewerAccess(problem.classroomId);
    if (!access.authorized) return Response.json({error: 'You do not have access to this practice problem.'}, {status: 401});
    return Response.json({id: problem.id, lessonId: problem.lessonId, question: problem.question, answer: problem.answer, explanation: problem.explanation, difficulty: problem.difficulty}, {headers: {'Cache-Control': 'private, no-store'}});
  } catch (error) { return failure(error); }
}

export async function PATCH(req: Request, {params}: {params: Promise<{id: string}>}) {
  if (!sameOrigin(req)) return Response.json({error: 'Request not allowed.'}, {status: 403});
  const user = await teacher();
  if (!user) return Response.json({error: 'Please sign in as the teacher.'}, {status: 401});
  const {id} = await params;
  if (!validId(id)) return Response.json({error: 'Invalid practice problem.'}, {status: 400});
  try {
    const ref = firestore().collection('practiceProblems').doc(id);
    const snapshot = await ref.get();
    const current = snapshot.data() as PracticeProblem | undefined;
    if (!snapshot.exists || !current || current.teacherUid !== user.uid) return Response.json({error: 'Practice problem not found.'}, {status: 404});
    const body = await req.json() as Record<string, unknown>;
    const next = sanitizePracticeProblem({...current, ...body}, current.lessonId);
    if (!next) return Response.json({error: 'Question, answer, explanation, and difficulty are required.'}, {status: 400});
    const status = isStatus(body.status) ? body.status : current.status;
    const updated = {...next, status, updatedAt: new Date().toISOString(), ...(status === 'approved' || status === 'rejected' ? {reviewedAt: new Date().toISOString(), reviewedBy: user.uid} : {})};
    await ref.set(updated, {merge: true});
    return Response.json({...current, ...updated}, {headers: {'Cache-Control': 'no-store'}});
  } catch (error) { return failure(error); }
}

export async function DELETE(req: Request, {params}: {params: Promise<{id: string}>}) {
  if (!sameOrigin(req)) return Response.json({error: 'Request not allowed.'}, {status: 403});
  const user = await teacher();
  if (!user) return Response.json({error: 'Please sign in as the teacher.'}, {status: 401});
  const {id} = await params;
  if (!validId(id)) return Response.json({error: 'Invalid practice problem.'}, {status: 400});
  try {
    const ref = firestore().collection('practiceProblems').doc(id);
    const snapshot = await ref.get();
    if (!snapshot.exists || snapshot.data()?.teacherUid !== user.uid) return Response.json({error: 'Practice problem not found.'}, {status: 404});
    await ref.delete();
    return Response.json({success: true});
  } catch (error) { return failure(error); }
}
