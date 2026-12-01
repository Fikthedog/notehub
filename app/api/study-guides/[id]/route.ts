import {deleteStudyGuide} from '@/lib/cloudinary';
import {firestore} from '@/lib/firebase-admin';
import {parseStudyGuideId} from '@/lib/study-guide-policy';
import {failure, sameOrigin, teacher} from '@/lib/server';

export const runtime = 'nodejs';

export async function DELETE(req: Request, {params}: {params: Promise<{id: string}>}) {
  if (!sameOrigin(req)) return Response.json({error: 'Request not allowed.'}, {status: 403});
  if (!await teacher()) return Response.json({error: 'Please sign in as the teacher.'}, {status: 401});
  const {id} = await params;
  if (!parseStudyGuideId(id)) return Response.json({error: 'Invalid study guide.'}, {status: 400});
  try {
    const db = firestore();
    const path = await db.runTransaction(async transaction => {
      const ref = db.collection('study_guides').doc(id);
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) return null;
      transaction.delete(ref);
      return snapshot.data()!.storagePath as unknown;
    });
    if (path === null) return Response.json({error: 'Study guide not found.'}, {status: 404});
    if (typeof path === 'string') {
      try { await deleteStudyGuide(path); } catch { console.error('Note Archive: a deleted study guide needs Cloudinary cleanup.'); }
    }
    return Response.json({success: true});
  } catch (error) { return failure(error); }
}
