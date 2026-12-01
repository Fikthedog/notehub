import {randomUUID} from 'node:crypto';
import {deleteStudyGuide, uploadStudyGuide} from '@/lib/cloudinary';
import {getClassroom} from '@/lib/classrooms';
import {firestore} from '@/lib/firebase-admin';
import {
  isStudyGuideTarget, MAX_STUDY_GUIDE_BYTES, parseStudyGuideId, sanitizePdfFilename,
  STUDY_GUIDE_TARGETS, studyGuideId, studyGuidePath, validPdfBytes, type StudyGuide,
} from '@/lib/study-guide-policy';
import {configured, failure, sameOrigin, teacher, viewerAccess} from '@/lib/server';

export const runtime = 'nodejs';

export async function GET() {
  if (!configured()) return Response.json({demo: true, studyGuides: []}, {headers: {'Cache-Control': 'no-store'}});
  try {
    const access = await viewerAccess();
    if (!access.authorized) return Response.json({error: 'Sign in with an approved student account to view study guides.'}, {status: 401, headers: {'Cache-Control': 'no-store'}});
    const classroomIds = new Set(access.classrooms.map(classroom => classroom.id));
    const snapshot = await firestore().collection('study_guides').get();
    const studyGuides = snapshot.docs.flatMap(doc => {
      const data = doc.data();
      const parsed = parseStudyGuideId(doc.id);
      const filename = sanitizePdfFilename(data.filename);
      const size = Number(data.size);
      if (!parsed || parsed.classroomId !== data.classroomId || parsed.target !== data.target ||
          !classroomIds.has(parsed.classroomId) || !filename || !Number.isInteger(size) || size < 1 || size > MAX_STUDY_GUIDE_BYTES ||
          !studyGuidePath(data.storageUrl, process.env.CLOUDINARY_CLOUD_NAME!)) return [];
      return [{id: doc.id, classroomId: parsed.classroomId, target: parsed.target, filename, size, uploadedAt: String(data.uploadedAt ?? '')} satisfies StudyGuide];
    }).sort((a, b) => STUDY_GUIDE_TARGETS.indexOf(a.target) - STUDY_GUIDE_TARGETS.indexOf(b.target));
    return Response.json({demo: false, studyGuides}, {headers: {'Cache-Control': 'no-store'}});
  } catch (error) { return failure(error); }
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({error: 'Request not allowed.'}, {status: 403});
  const user = await teacher();
  if (!user) return Response.json({error: 'Please sign in as the teacher.'}, {status: 401});
  const contentLength = Number(req.headers.get('content-length') || 0);
  if (contentLength > MAX_STUDY_GUIDE_BYTES + 200_000) return Response.json({error: 'Study guides must be PDF files under 15 MB.'}, {status: 413});
  try {
    const form = await req.formData();
    const file = form.get('file');
    const classroomId = form.get('classroomId');
    const target = form.get('target');
    const filename = file instanceof File ? sanitizePdfFilename(file.name) : null;
    if (!(file instanceof File) || file.type !== 'application/pdf' || !filename || file.size < 1 || file.size > MAX_STUDY_GUIDE_BYTES ||
        typeof classroomId !== 'string' || !isStudyGuideTarget(target)) {
      return Response.json({error: 'Choose a classroom destination and a PDF file under 15 MB.'}, {status: 400});
    }
    const documentId = studyGuideId(classroomId, target);
    if (!documentId || !await getClassroom(classroomId)) return Response.json({error: 'Classroom not found.'}, {status: 404});
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!validPdfBytes(bytes)) return Response.json({error: 'The selected file is not a valid PDF.'}, {status: 400});

    const db = firestore();
    const ref = db.collection('study_guides').doc(documentId);
    const previous = await ref.get();
    const stored = await uploadStudyGuide(file, randomUUID());
    const uploadedAt = new Date().toISOString();
    try {
      await ref.set({classroomId, target, filename, size: file.size, storageUrl: stored.url, storagePath: stored.path, uploadedAt, uploadedBy: user.uid});
    } catch (error) {
      try { await deleteStudyGuide(stored.path); } catch { console.error('Note Archive: an unused study guide needs Cloudinary cleanup.'); }
      throw error;
    }
    const oldPath = previous.data()?.storagePath;
    if (typeof oldPath === 'string' && oldPath !== stored.path) {
      try { await deleteStudyGuide(oldPath); } catch { console.error('Note Archive: a replaced study guide needs Cloudinary cleanup.'); }
    }
    return Response.json({id: documentId, classroomId, target, filename, size: file.size, uploadedAt} satisfies StudyGuide, {status: previous.exists ? 200 : 201, headers: {'Cache-Control': 'no-store'}});
  } catch (error) { return failure(error); }
}
