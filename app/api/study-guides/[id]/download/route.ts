import {firestore} from '@/lib/firebase-admin';
import {
  MAX_STUDY_GUIDE_BYTES, parseStudyGuideId, sanitizePdfFilename, studyGuidePath, validPdfBytes,
} from '@/lib/study-guide-policy';
import {failure, viewerAccess} from '@/lib/server';

export const runtime = 'nodejs';

export async function GET(_req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const parsed = parseStudyGuideId(id);
  if (!parsed) return Response.json({error: 'Invalid study guide.'}, {status: 400});
  try {
    const snapshot = await firestore().collection('study_guides').doc(id).get();
    if (!snapshot.exists) return Response.json({error: 'Study guide not found.'}, {status: 404});
    const data = snapshot.data()!;
    if (data.classroomId !== parsed.classroomId || data.target !== parsed.target) return Response.json({error: 'Study guide not found.'}, {status: 404});
    const access = await viewerAccess(parsed.classroomId);
    if (!access.authorized) return Response.json({error: 'Sign in with an approved student account to download this study guide.'}, {status: 401, headers: {'Cache-Control': 'no-store'}});
    const path = studyGuidePath(data.storageUrl, process.env.CLOUDINARY_CLOUD_NAME!);
    const filename = sanitizePdfFilename(data.filename);
    if (!path || !filename || !Number.isInteger(data.size) || data.size < 1 || data.size > MAX_STUDY_GUIDE_BYTES) {
      return Response.json({error: 'Study guide not found.'}, {status: 404});
    }
    const response = await fetch(data.storageUrl, {cache: 'no-store', signal: AbortSignal.timeout(20_000)});
    if (!response.ok) throw new Error('Study guide download failed.');
    const declaredSize = Number(response.headers.get('content-length') || 0);
    if (declaredSize > MAX_STUDY_GUIDE_BYTES) throw new Error('Study guide is too large.');
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!validPdfBytes(bytes)) throw new Error('Stored study guide is invalid.');
    const asciiName = filename.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
    return new Response(bytes.buffer as ArrayBuffer, {headers: {
      'Content-Type': 'application/pdf',
      'Content-Length': String(bytes.length),
      'Content-Disposition': `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    }});
  } catch (error) {
    if (error instanceof Error && /study guide/i.test(error.message)) {
      console.error('Note Archive study guide download failed:', error.message);
      return Response.json({error: 'Could not download this study guide. Please try again shortly.'}, {status: 502});
    }
    return failure(error);
  }
}
