import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isStudyGuideTarget, MAX_STUDY_GUIDE_BYTES, parseStudyGuideId, sanitizePdfFilename,
  studyGuideId, studyGuidePath, validPdfBytes,
} from '../lib/study-guide-policy.ts';

const classroomId = '32b9f99e-8a32-4bb8-8498-e620a66af613';

test('study guides have one safe destination for every unit and the final', () => {
  for (let unit = 1; unit <= 9; unit++) assert.equal(isStudyGuideTarget(`unit-${unit}`), true);
  assert.equal(isStudyGuideTarget('final'), true);
  assert.equal(isStudyGuideTarget('unit-10'), false);
  assert.equal(isStudyGuideTarget('../final'), false);
});

test('study guide document IDs bind a guide to its classroom and destination', () => {
  const id = studyGuideId(classroomId, 'unit-4');
  assert.equal(id, `${classroomId}--unit-4`);
  assert.deepEqual(parseStudyGuideId(id), {classroomId, target:'unit-4'});
  assert.equal(parseStudyGuideId(`${classroomId}--unit-10`), null);
  assert.equal(studyGuideId('not-a-classroom', 'final'), null);
});

test('PDF filenames are plain, bounded, and cannot inject a path', () => {
  assert.equal(sanitizePdfFilename(' C:\\fakepath\\Unit 2 Review.pdf '), 'Unit 2 Review.pdf');
  assert.equal(sanitizePdfFilename('../Final\u0000 Guide.PDF'), 'Final Guide.PDF');
  assert.equal(sanitizePdfFilename('guide.docx'), null);
  assert.equal(sanitizePdfFilename('x'.repeat(140) + '.pdf'), null);
});

test('uploaded study guides require a PDF signature, EOF marker, and size limit', () => {
  const valid = new TextEncoder().encode('%PDF-1.7\nexample\n%%EOF\n');
  assert.equal(validPdfBytes(valid), true);
  assert.equal(validPdfBytes(new TextEncoder().encode('not a pdf\n%%EOF')), false);
  assert.equal(validPdfBytes(new TextEncoder().encode('%PDF-1.7\nmissing end')), false);
  assert.equal(validPdfBytes(new Uint8Array(MAX_STUDY_GUIDE_BYTES + 1)), false);
});

test('stored guide URLs must belong to the configured Cloudinary raw guide folder', () => {
  const url = 'https://res.cloudinary.com/classroom/raw/upload/v1234567890/notehub/guides/32b9f99e-8a32-4bb8-8498-e620a66af613.pdf';
  assert.equal(studyGuidePath(url, 'classroom'), 'notehub/guides/32b9f99e-8a32-4bb8-8498-e620a66af613.pdf');
  assert.equal(studyGuidePath(url.replace('/raw/', '/image/'), 'classroom'), null);
  assert.equal(studyGuidePath(url.replace('/classroom/', '/other/'), 'classroom'), null);
  assert.equal(studyGuidePath(url.replace('/guides/', '/other/'), 'classroom'), null);
});
