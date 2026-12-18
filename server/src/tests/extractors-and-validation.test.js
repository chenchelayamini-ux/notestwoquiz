import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import JSZip from 'jszip';

// Configure isolated temp DB before importing app modules
const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'note2quiz-test-'));
process.env.DB_PATH = path.join(tmpDir, 'test.sqlite');

const { extractFromFile } = await import('../services/extractors/index.js');
const { selectRelevantChunks, selectBalancedChunks } = await import('../services/retrievalService.js');
const { validateAndCleanQuestions, evaluateDeterministicAnswer } = await import('../services/validationService.js');
const { getDb } = await import('../db/database.js');
const { createApp } = await import('../index.js');

async function makeTempPptx(filePath) {
  const zip = new JSZip();
  zip.file(
    'ppt/slides/slide1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
    <p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
      <p:cSld><p:spTree><p:sp><p:txBody>
        <a:p><a:r><a:t>Cellular Respiration Overview</a:t></a:r></a:p>
        <a:p><a:r><a:t>Glycolysis occurs in the cytoplasm and produces 2 ATP.</a:t></a:r></a:p>
      </p:txBody></p:sp></p:spTree></p:cSld>
    </p:sld>`
  );
  zip.file(
    'ppt/notesSlides/notesSlide1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
    <p:notes xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
      <p:cSld><p:spTree><p:sp><p:txBody>
        <a:p><a:r><a:t>Remember: Glycolysis does not require oxygen.</a:t></a:r></a:p>
      </p:txBody></p:sp></p:spTree></p:cSld>
    </p:notes>`
  );
  const buf = await zip.generateAsync({ type: 'nodebuffer' });
  await fs.writeFile(filePath, buf);
}

function createMinimalPdfBuffer(text) {
  const escaped = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const stream = `BT /F1 12 Tf 72 720 Td (${escaped}) Tj ET`;
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream\n${stream}\nendstream endobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefStart = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

test('Extractors: TXT, PPTX, PDF, and error cases', async () => {
  const txtPath = path.join(tmpDir, 'notes.txt');
  await fs.writeFile(txtPath, 'Mitochondria are the powerhouse of the cell.\nATP is synthesized via oxidative phosphorylation.');
  const txtRes = await extractFromFile(txtPath, 'notes.txt');
  assert.equal(txtRes.extension, '.txt');
  assert.ok(txtRes.sections[0].content.includes('Mitochondria'));

  const pptxPath = path.join(tmpDir, 'slides.pptx');
  await makeTempPptx(pptxPath);
  const pptxRes = await extractFromFile(pptxPath, 'slides.pptx');
  assert.equal(pptxRes.extension, '.pptx');
  assert.equal(pptxRes.pageOrSectionCount, 1);
  assert.ok(pptxRes.sections[0].content.includes('Glycolysis occurs in the cytoplasm'));
  assert.ok(pptxRes.sections[0].content.includes('does not require oxygen'));

  const pdfPath = path.join(tmpDir, 'lecture.pdf');
  await fs.writeFile(pdfPath, createMinimalPdfBuffer('Photosynthesis converts light energy into chemical energy.'));
  const pdfRes = await extractFromFile(pdfPath, 'lecture.pdf');
  assert.equal(pdfRes.extension, '.pdf');
  assert.equal(pdfRes.pageOrSectionCount, 1);
  assert.ok(pdfRes.sections[0].content.includes('Photosynthesis converts light energy'));

  const badExtPath = path.join(tmpDir, 'image.png');
  await fs.writeFile(badExtPath, 'fake');
  await assert.rejects(() => extractFromFile(badExtPath, 'image.png'), /Unsupported file format/);

  const emptyPath = path.join(tmpDir, 'empty.txt');
  await fs.writeFile(emptyPath, '');
  await assert.rejects(() => extractFromFile(emptyPath, 'empty.txt'), /empty/);
});

test('ValidationService: schema validation, deduplication, and answer evaluation', () => {
  const raw = [
    {
      type: 'mcq',
      question: 'Where does glycolysis occur in the cell?',
      options: ['Nucleus', 'Cytoplasm', 'Golgi apparatus', 'Lysosome'],
      correctAnswer: 'Cytoplasm',
      topic: 'Glycolysis',
      sourceFile: 'slides.pptx',
      sourceSection: 'Slide 1',
      explanation: 'The notes state that glycolysis occurs in the cytoplasm.',
    },
    {
      // Duplicate stem should be rejected
      type: 'mcq',
      question: 'Where does glycolysis occur in the cell?',
      options: ['Nucleus', 'Cytoplasm', 'Golgi apparatus', 'Lysosome'],
      correctAnswer: 'Cytoplasm',
      topic: 'Glycolysis',
      sourceFile: 'slides.pptx',
      sourceSection: 'Slide 1',
      explanation: 'Duplicate question stem.',
    },
    {
      // Invalid MCQ with only 2 options should be rejected
      type: 'mcq',
      question: 'Which molecule stores cellular energy?',
      options: ['ATP', 'DNA'],
      correctAnswer: 'ATP',
      topic: 'Energy',
      sourceFile: 'notes.txt',
      sourceSection: 'Lines 1-2',
      explanation: 'ATP stores energy.',
    },
    {
      type: 'true_false',
      question: 'Glycolysis requires oxygen to proceed.',
      options: ['true', 'false'],
      correctAnswer: 'false',
      topic: 'Glycolysis',
      sourceFile: 'slides.pptx',
      sourceSection: 'Slide 1',
      explanation: 'Speaker notes clarify glycolysis does not require oxygen.',
    },
    {
      type: 'fill_blank',
      question: 'Photosynthesis converts light energy into [blank] energy.',
      options: [],
      correctAnswer: 'chemical',
      acceptableAnswers: ['chemical'],
      topic: 'Photosynthesis',
      sourceFile: 'lecture.pdf',
      sourceSection: 'Page 1',
      explanation: 'Page 1 explicitly states chemical energy.',
    },
  ];

  const { valid, rejected } = validateAndCleanQuestions(raw, {
    allowedTypes: ['mcq', 'true_false', 'fill_blank'],
    availableFiles: ['Week1/slides.pptx', 'notes.txt', 'lecture.pdf'],
  });

  assert.equal(valid.length, 3);
  assert.equal(rejected.length, 2);
  assert.equal(valid[0].sourceFile, 'Week1/slides.pptx');
  assert.equal(valid[1].correctAnswer, 'False');
  assert.ok(valid[2].question.includes('_____'));

  const evalMcq = evaluateDeterministicAnswer(
    { type: 'mcq', correct_answer: 'Cytoplasm', acceptable_answers_json: '[]' },
    'Cytoplasm'
  );
  assert.equal(evalMcq.isCorrect, true);

  const evalFillExact = evaluateDeterministicAnswer(
    { type: 'fill_blank', correct_answer: 'chemical', acceptable_answers_json: '["chemical"]' },
    'Chemical'
  );
  assert.equal(evalFillExact.isCorrect, true);
  assert.equal(evalFillExact.needsSemanticCheck, false);

  const evalFillOther = evaluateDeterministicAnswer(
    { type: 'fill_blank', correct_answer: 'chemical', acceptable_answers_json: '["chemical"]' },
    'stored glucose energy'
  );
  assert.equal(evalFillOther.needsSemanticCheck, true);
});

test('RetrievalService: BM25 relevance & balanced chunk selection', () => {
  const chunks = [
    { file_id: 'f1', relative_path: 'a.txt', source_label: 'S1', content: 'Linear algebra eigenvalues and eigenvectors.' },
    { file_id: 'f2', relative_path: 'b.txt', source_label: 'S1', content: 'Mitochondria synthesize ATP via electron transport chain.' },
    { file_id: 'f3', relative_path: 'c.txt', source_label: 'S1', content: 'HTTP status codes 200 OK and 404 Not Found.' },
  ];

  const top = selectRelevantChunks(chunks, 'How do mitochondria produce ATP?', 2);
  assert.equal(top[0].relative_path, 'b.txt');

  const balanced = selectBalancedChunks(chunks, 10000);
  assert.equal(balanced.length, 3);
});

test('HTTP API: study set upload, answer redaction before submission, and analytics', async () => {
  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Health check
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);

    // 2. Create study set
    const createRes = await fetch(`${baseUrl}/api/study-sets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Biology Midterm' }),
    });
    assert.equal(createRes.status, 201);
    const { studySet } = await createRes.json();

    // 3. Upload folder batch with valid TXT, valid PPTX, and unsupported JPG
    const pptxBuf = await fs.readFile(path.join(tmpDir, 'slides.pptx'));
    const form = new FormData();
    form.append('files', new Blob(['Cell membrane controls transport across the cell.']), 'membrane.txt');
    form.append('files', new Blob([pptxBuf]), 'respiration.pptx');
    form.append('files', new Blob(['binary']), 'diagram.jpg');
    form.append(
      'relativePaths',
      JSON.stringify([
        'Biology/Week1/membrane.txt',
        'Biology/Week2/respiration.pptx',
        'Biology/Assets/diagram.jpg',
      ])
    );

    const uploadRes = await fetch(`${baseUrl}/api/study-sets/${studySet.id}/files`, {
      method: 'POST',
      body: form,
    });
    assert.equal(uploadRes.status, 201);
    const uploadJson = await uploadRes.json();
    assert.equal(uploadJson.summary.ready, 2);
    assert.equal(uploadJson.summary.failed, 1);

    // 4. Insert a quiz directly into DB to verify answer redaction & submission flow
    const db = getDb();
    const quizId = randomUUID();
    const q1Id = randomUUID();
    db.prepare(`
      INSERT INTO quizzes (id, study_set_id, title, mode, difficulty, requested_count, actual_count, question_types, total_questions, started_at)
      VALUES (?, ?, 'Bio Check', 'standard', 'easy', 1, 1, '["mcq"]', 1, ?)
    `).run(quizId, studySet.id, new Date().toISOString());

    db.prepare(`
      INSERT INTO quiz_questions (id, quiz_id, question_index, type, question_text, options_json, correct_answer, topic, source_file, source_section, base_explanation)
      VALUES (?, ?, 0, 'mcq', 'Where does glycolysis occur?', '["Nucleus","Cytoplasm","Ribosome","Membrane"]', 'Cytoplasm', 'Glycolysis', 'Biology/Week2/respiration.pptx', 'Slide 1', 'Notes say glycolysis occurs in the cytoplasm.')
    `).run(q1Id, quizId);

    // Unanswered GET must NOT leak correctAnswer
    const getQuizRes = await fetch(`${baseUrl}/api/quizzes/${quizId}`);
    const quizDataBefore = await getQuizRes.json();
    assert.equal(quizDataBefore.questions[0].answered, false);
    assert.equal(quizDataBefore.questions[0].correctAnswer, undefined);

    // Submit wrong answer and verify immediate explanation + source
    const ansRes = await fetch(`${baseUrl}/api/quizzes/${quizId}/answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questionId: q1Id, userAnswer: 'Nucleus' }),
    });
    assert.equal(ansRes.status, 200);
    const ansJson = await ansRes.json();
    assert.equal(ansJson.isCorrect, false);
    assert.equal(ansJson.correctAnswer, 'Cytoplasm');
    assert.equal(ansJson.sourceSection, 'Slide 1');
    assert.ok(ansJson.feedback.whySelectedIncorrect.length > 0);

    // Complete quiz and check results + analytics
    const completeRes = await fetch(`${baseUrl}/api/quizzes/${quizId}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ timeTakenSeconds: 42 }),
    });
    assert.equal(completeRes.status, 200);

    const resultsRes = await fetch(`${baseUrl}/api/quizzes/${quizId}/results`);
    const resultsJson = await resultsRes.json();
    assert.equal(resultsJson.summary.incorrectCount, 1);
    assert.equal(resultsJson.weakTopics[0].topic, 'Glycolysis');

    const analyticsRes = await fetch(`${baseUrl}/api/analytics/overview`);
    const analyticsJson = await analyticsRes.json();
    assert.equal(analyticsJson.totals.completedQuizzes, 1);
    assert.equal(analyticsJson.totals.missedQuestionsCount, 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
});
