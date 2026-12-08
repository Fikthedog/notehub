import 'server-only';
import {getAISecrets, type AIProvider} from './ai-config';
import {sanitizeGeneratedProblems} from './practice-problems';
import {imagePath} from './security';

export type GenerationProvider = AIProvider;

type LessonInput = {id: string; title: string; curriculumLesson?: string | null; description?: string; keyIdeas?: string; images?: string[]};

function lessonImages(lesson: LessonInput) {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME || '';
  return (lesson.images || []).filter((url): url is string => imagePath(url, cloudName) !== null).slice(0, 8);
}

const systemPrompt = `You create AP Calculus practice problems for a teacher review queue. Read the attached board-note images carefully and base questions on the visible mathematics, examples, definitions, and methods in those notes. Use Key ideas as additional context, but never let a curriculum label replace the actual notes. Never invent a topic that is not supported. If the notes are blurry, incomplete, or unclear, make the uncertainty explicit in the explanation and avoid guessing. Every question must be a specific, solvable math exercise with concrete values, functions, notation, or a visible method; never return a generic discussion question. Return JSON only in the form {"problems":[{"question":"...","answer":"...","explanation":"...","difficulty":"easy|medium|hard","sourceEvidence":"..."}]}. Generate exactly five specific, varied problems when the source supports it.`;

function userPrompt(lesson: LessonInput) {
  return `Lesson ID: ${lesson.id}\nLesson title: ${lesson.title}\nCurriculum destination: ${lesson.curriculumLesson || 'not provided'}\nKey ideas: ${lesson.keyIdeas || 'not provided'}\nTeacher context: ${lesson.description || 'not provided'}\nAttached board-note images: ${lessonImages(lesson).length}.\nGenerate five specific, solvable AP Calculus math problems. Every question must require mathematical work such as calculating, differentiating, integrating, solving, estimating, interpreting a graph, or evaluating a limit. Do not write generic prompts such as “explain the central idea.” Use concrete functions, values, notation, examples, or methods visibly present in the attached notes. Each problem must include sourceEvidence naming the exact visible formula, example, or method it uses.`;
}

function extractJson(value: string) {
  const fenced = value.match(/```(?:json)?\s*([\s\S]*?)\s*```/i)?.[1] || value;
  try { return JSON.parse(fenced); } catch { return null; }
}

async function callOpenAI(apiKey: string, model: string, lesson: LessonInput) {
  const content = [{type: 'text', text: userPrompt(lesson)}, ...lessonImages(lesson).map(url => ({type: 'image_url', image_url: {url}}))];
  const response = await fetch('https://api.openai.com/v1/chat/completions', {method: 'POST', headers: {'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}`}, body: JSON.stringify({model, temperature: 0.2, response_format: {type: 'json_object'}, messages: [{role: 'system', content: systemPrompt}, {role: 'user', content}]}), signal: AbortSignal.timeout(45_000)});
  if (!response.ok) throw new Error('OpenAI could not generate practice problems.');
  const data = await response.json() as {choices?: Array<{message?: {content?: string}}>};
  return extractJson(data.choices?.[0]?.message?.content || '');
}

async function imageContent(url: string) {
  try {
    const response = await fetch(url, {signal: AbortSignal.timeout(15_000)});
    if (!response.ok) return null;
    const contentType = response.headers.get('content-type')?.split(';')[0].toLowerCase();
    if (!contentType || !['image/jpeg', 'image/png', 'image/webp'].includes(contentType)) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > 4_000_000) return null;
    return {type: 'image' as const, source: {type: 'base64' as const, media_type: contentType, data: bytes.toString('base64')}};
  } catch { return null; }
}

async function callAnthropic(apiKey: string, model: string, lesson: LessonInput) {
  const images = (await Promise.all(lessonImages(lesson).map(imageContent))).filter((image): image is NonNullable<typeof image> => Boolean(image));
  const content = [{type: 'text' as const, text: userPrompt(lesson)}, ...images];
  const response = await fetch('https://api.anthropic.com/v1/messages', {method: 'POST', headers: {'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01'}, body: JSON.stringify({model, max_tokens: 5000, system: systemPrompt, messages: [{role: 'user', content}]}), signal: AbortSignal.timeout(45_000)});
  if (!response.ok) throw new Error('Claude could not generate practice problems.');
  const data = await response.json() as {content?: Array<{type?: string; text?: string}>};
  return extractJson(data.content?.find(item => item.type === 'text')?.text || '');
}

export async function generatePracticeProblems(provider: GenerationProvider, lesson: LessonInput) {
  if (!lessonImages(lesson).length) throw new Error('No valid board-note images are available for this lesson. Re-upload the notes before generating problems.');
  const secrets = await getAISecrets();
  const config = secrets[provider];
  if (!config) throw new Error(`${provider === 'openai' ? 'OpenAI' : 'Claude'} is not connected yet. Add its API key in AI connections.`);
  const raw = provider === 'openai' ? await callOpenAI(config.apiKey, config.model, lesson) : await callAnthropic(config.apiKey, config.model, lesson);
  const problems = sanitizeGeneratedProblems(raw, lesson.id);
  if (problems.length < 1) throw new Error('The AI returned an invalid practice-problem format. Please try again.');
  return problems;
}
