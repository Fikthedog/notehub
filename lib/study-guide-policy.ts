import {validClassroomId} from './classroom-policy.ts';

export const MAX_STUDY_GUIDE_BYTES = 15_000_000;
export const STUDY_GUIDE_TARGETS = [
  'unit-1', 'unit-2', 'unit-3', 'unit-4', 'unit-5',
  'unit-6', 'unit-7', 'unit-8', 'unit-9', 'final',
] as const;

export type StudyGuideTarget = typeof STUDY_GUIDE_TARGETS[number];

export type StudyGuide = {
  id: string;
  classroomId: string;
  target: StudyGuideTarget;
  filename: string;
  size: number;
  uploadedAt: string;
};

export const isStudyGuideTarget = (value: unknown): value is StudyGuideTarget =>
  typeof value === 'string' && (STUDY_GUIDE_TARGETS as readonly string[]).includes(value);

export function studyGuideId(classroomId: unknown, target: unknown): string | null {
  return validClassroomId(classroomId) && isStudyGuideTarget(target) ? `${classroomId}--${target}` : null;
}

export function parseStudyGuideId(value: unknown): {classroomId: string; target: StudyGuideTarget} | null {
  if (typeof value !== 'string' || value.length > 80) return null;
  const separator = value.lastIndexOf('--');
  if (separator < 1) return null;
  const classroomId = value.slice(0, separator);
  const target = value.slice(separator + 2);
  return studyGuideId(classroomId, target) === value ? {classroomId, target: target as StudyGuideTarget} : null;
}

export function sanitizePdfFilename(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const filename = value
    .split(/[\\/]/).pop()!
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return filename.length >= 5 && filename.length <= 140 && filename.toLowerCase().endsWith('.pdf') ? filename : null;
}

export function validPdfBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 8 || bytes.length > MAX_STUDY_GUIDE_BYTES) return false;
  const header = new TextDecoder('ascii').decode(bytes.slice(0, 5));
  const tail = new TextDecoder('ascii').decode(bytes.slice(Math.max(0, bytes.length - 2048)));
  return header === '%PDF-' && tail.includes('%%EOF');
}

export function studyGuidePath(value: unknown, cloudName: string): string | null {
  if (typeof value !== 'string' || !/^[a-z0-9_-]+$/.test(cloudName)) return null;
  const prefix = `https://res.cloudinary.com/${cloudName}/raw/upload/`;
  if (!value.startsWith(prefix)) return null;
  const match = /^v[0-9]+\/(notehub\/guides\/([0-9a-f-]+)\.pdf)$/.exec(value.slice(prefix.length));
  return match && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(match[2]) ? match[1] : null;
}
