import {failure, sameOrigin, teacher} from '@/lib/server';
import {getAIStatus, removeAIConfig, saveAIConfig, type AIProvider} from '@/lib/ai-config';

export const runtime = 'nodejs';
const isProvider = (value: unknown): value is AIProvider => value === 'openai' || value === 'anthropic';

export async function GET() {
  if (!await teacher()) return Response.json({error: 'Please sign in as the teacher.'}, {status: 401});
  try { return Response.json({providers: await getAIStatus()}, {headers: {'Cache-Control': 'no-store'}}); }
  catch (error) { return failure(error); }
}

export async function PUT(req: Request) {
  if (!sameOrigin(req)) return Response.json({error: 'Request not allowed.'}, {status: 403});
  const user = await teacher();
  if (!user) return Response.json({error: 'Please sign in as the teacher.'}, {status: 401});
  try {
    const body = await req.json() as {provider?: unknown; apiKey?: unknown; model?: unknown};
    if (!isProvider(body.provider) || typeof body.apiKey !== 'string' || !body.apiKey.trim()) return Response.json({error: 'Choose a provider and enter an API key.'}, {status: 400});
    await saveAIConfig(body.provider, body.apiKey, typeof body.model === 'string' ? body.model : undefined, user.uid);
    return Response.json({providers: await getAIStatus()}, {headers: {'Cache-Control': 'no-store'}});
  } catch (error) { return Response.json({error: error instanceof Error ? error.message : 'Could not save the AI connection.'}, {status: 400}); }
}

export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return Response.json({error: 'Request not allowed.'}, {status: 403});
  if (!await teacher()) return Response.json({error: 'Please sign in as the teacher.'}, {status: 401});
  try {
    const body = await req.json() as {provider?: unknown};
    if (!isProvider(body.provider)) return Response.json({error: 'Choose a valid provider.'}, {status: 400});
    await removeAIConfig(body.provider);
    return Response.json({providers: await getAIStatus()}, {headers: {'Cache-Control': 'no-store'}});
  } catch (error) { return failure(error); }
}
