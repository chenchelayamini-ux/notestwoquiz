import { z } from 'zod';

export const GeneratedQuestionSchema = z.object({
  type: z.enum(['mcq', 'true_false', 'fill_blank']),
  question: z.string().trim().min(8),
  options: z.array(z.string().trim()).optional().default([]),
  correctAnswer: z.string().trim().min(1),
  acceptableAnswers: z.array(z.string().trim()).optional().default([]),
  topic: z.string().trim().min(2),
  sourceFile: z.string().trim().min(1),
  sourceSection: z.string().trim().min(1),
  sourceExcerpt: z.string().trim().optional().default(''),
  explanation: z.string().trim().min(10),
});

export function normalizeText(value) {
  return (value || '')
    .toLowerCase()
    .replace(/[_`'".,!?;:()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenJaccard(a, b) {
  const setA = new Set(normalizeText(a).split(' ').filter(Boolean));
  const setB = new Set(normalizeText(b).split(' ').filter(Boolean));
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection++;
  }
  return intersection / (setA.size + setB.size - intersection);
}

function isDuplicateQuestion(candidateStem, existingStems) {
  const norm = normalizeText(candidateStem);
  for (const prev of existingStems) {
    if (norm === normalizeText(prev)) return true;
    if (tokenJaccard(candidateStem, prev) >= 0.82) return true;
  }
  return false;
}

function resolveSourceFile(sourceFile, availableFiles) {
  if (!availableFiles || availableFiles.length === 0) return sourceFile;
  const exact = availableFiles.find((f) => f.toLowerCase() === sourceFile.toLowerCase());
  if (exact) return exact;

  const base = sourceFile.split(/[\\/]/).pop()?.toLowerCase();
  if (base) {
    const byBase = availableFiles.find((f) => f.split(/[\\/]/).pop()?.toLowerCase() === base);
    if (byBase) return byBase;
  }

  return availableFiles[0];
}

/**
 * Validates AI-generated questions against structural, correctness, and deduplication rules.
 */
export function validateAndCleanQuestions(
  rawItems,
  { allowedTypes = ['mcq', 'true_false', 'fill_blank'], existingStems = [], availableFiles = [] } = {}
) {
  const valid = [];
  const rejected = [];
  const seenStems = [...existingStems];

  if (!Array.isArray(rawItems)) {
    return { valid: [], rejected: [{ reason: 'AI output was not an array' }] };
  }

  for (const raw of rawItems) {
    const parsed = GeneratedQuestionSchema.safeParse(raw);
    if (!parsed.success) {
      rejected.push({ raw, reason: 'Schema validation failed' });
      continue;
    }

    const q = { ...parsed.data };

    if (!allowedTypes.includes(q.type)) {
      rejected.push({ raw, reason: `Disallowed question type: ${q.type}` });
      continue;
    }

    if (isDuplicateQuestion(q.question, seenStems)) {
      rejected.push({ raw, reason: 'Duplicate or near-duplicate question stem' });
      continue;
    }

    if (q.type === 'mcq') {
      const uniqueOptions = [];
      const seenOpts = new Set();
      for (const opt of q.options) {
        const cleaned = opt.replace(/^[A-D][).:\s-]+/i, '').trim() || opt.trim();
        const key = cleaned.toLowerCase();
        if (cleaned && !seenOpts.has(key)) {
          seenOpts.add(key);
          uniqueOptions.push(opt.trim());
        }
      }
      if (uniqueOptions.length !== 4) {
        rejected.push({ raw, reason: `MCQ must have 4 unique options (got ${uniqueOptions.length})` });
        continue;
      }

      // Match correctAnswer to one of the 4 options
      let matchedOption = uniqueOptions.find(
        (opt) => opt.toLowerCase() === q.correctAnswer.toLowerCase()
      );
      if (!matchedOption) {
        // Check letter prefix e.g. "A" or "Option B"
        const letterMatch = q.correctAnswer.trim().match(/^(?:option\s*)?([A-D])$/i);
        if (letterMatch) {
          const idx = letterMatch[1].toUpperCase().charCodeAt(0) - 65;
          matchedOption = uniqueOptions[idx];
        }
      }
      if (!matchedOption) {
        matchedOption = uniqueOptions.find(
          (opt) => normalizeText(opt) === normalizeText(q.correctAnswer)
        );
      }

      if (!matchedOption) {
        rejected.push({ raw, reason: 'MCQ correctAnswer does not match any of the 4 options' });
        continue;
      }

      q.options = uniqueOptions;
      q.correctAnswer = matchedOption;
      q.acceptableAnswers = [matchedOption];
    } else if (q.type === 'true_false') {
      const normAns = q.correctAnswer.trim().toLowerCase();
      if (normAns === 'true' || normAns === 't') {
        q.correctAnswer = 'True';
      } else if (normAns === 'false' || normAns === 'f') {
        q.correctAnswer = 'False';
      } else {
        rejected.push({ raw, reason: `Invalid true_false correctAnswer: ${q.correctAnswer}` });
        continue;
      }
      q.options = ['True', 'False'];
      q.acceptableAnswers = [q.correctAnswer];
    } else if (q.type === 'fill_blank') {
      let stem = q.question.replace(/\[blank\]|_{2,}|\{\s*blank\s*\}/gi, '_____');
      if (!stem.includes('_____')) {
        rejected.push({ raw, reason: 'Fill-in-the-blank question missing blank placeholder (_____)' });
        continue;
      }
      q.question = stem;
      q.options = [];
      const acc = new Set([q.correctAnswer.trim(), ...q.acceptableAnswers.map((a) => a.trim()).filter(Boolean)]);
      q.acceptableAnswers = Array.from(acc);
    }

    q.sourceFile = resolveSourceFile(q.sourceFile, availableFiles);
    seenStems.push(q.question);
    valid.push(q);
  }

  return { valid, rejected };
}

/**
 * Deterministically evaluates MCQ / True-False and performs exact/normalized check on Fill-in-the-blank.
 */
export function evaluateDeterministicAnswer(questionRow, userAnswer) {
  const cleanedUser = (userAnswer || '').trim();
  if (!cleanedUser) {
    return { isCorrect: false, needsSemanticCheck: false };
  }

  if (questionRow.type === 'mcq' || questionRow.type === 'true_false') {
    const isCorrect =
      normalizeText(cleanedUser) === normalizeText(questionRow.correct_answer);
    return { isCorrect, needsSemanticCheck: false };
  }

  // fill_blank
  let acceptable = [];
  try {
    acceptable = JSON.parse(questionRow.acceptable_answers_json || '[]');
  } catch {
    acceptable = [];
  }
  const allValid = [questionRow.correct_answer, ...acceptable].filter(Boolean);
  const normUser = normalizeText(cleanedUser);

  const exactHit = allValid.some((ans) => normalizeText(ans) === normUser);
  if (exactHit) {
    return { isCorrect: true, needsSemanticCheck: false };
  }

  return { isCorrect: false, needsSemanticCheck: true };
}
