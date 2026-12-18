import { GoogleGenAI, Type } from '@google/genai';
import { config } from '../config.js';
import { formatChunksForPrompt } from './retrievalService.js';
import { validateAndCleanQuestions } from './validationService.js';

function getApiKey() {
  return (process.env.GEMINI_API_KEY || config.geminiApiKey || '').trim();
}

export function isGeminiConfigured() {
  const key = getApiKey();
  return Boolean(key && key !== 'your_google_gemini_api_key_here');
}

function getClient() {
  const apiKey = getApiKey();
  if (!apiKey || apiKey === 'your_google_gemini_api_key_here') {
    const err = new Error(
      'Google Gemini API key is not configured. Add GEMINI_API_KEY to server/.env and restart the server.'
    );
    err.statusCode = 503;
    err.code = 'GEMINI_NOT_CONFIGURED';
    throw err;
  }
  return new GoogleGenAI({ apiKey });
}

const QUIZ_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          type: {
            type: Type.STRING,
            description: 'Must be one of: mcq, true_false, fill_blank',
          },
          question: {
            type: Type.STRING,
            description: 'The question text. For fill_blank, include _____ where the blank goes.',
          },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              'For mcq: exactly 4 plausible distinct options. For true_false: ["True","False"]. For fill_blank: [].',
          },
          correctAnswer: {
            type: Type.STRING,
            description:
              'For mcq: must match one of the 4 options verbatim. For true_false: "True" or "False". For fill_blank: concise canonical answer.',
          },
          acceptableAnswers: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'For fill_blank: list of acceptable short answer variants.',
          },
          topic: {
            type: Type.STRING,
            description: 'Short 2-4 word topic/concept name from the notes.',
          },
          sourceFile: {
            type: Type.STRING,
            description: 'Exact SOURCE FILE path from the provided context.',
          },
          sourceSection: {
            type: Type.STRING,
            description: 'Exact SECTION label (e.g. Page 2, Slide 4, Section 1) from the provided context.',
          },
          sourceExcerpt: {
            type: Type.STRING,
            description: 'Short verbatim sentence or phrase from the notes supporting the answer.',
          },
          explanation: {
            type: Type.STRING,
            description: 'Clear, simple explanation grounded strictly in the provided notes.',
          },
        },
        required: [
          'type',
          'question',
          'options',
          'correctAnswer',
          'topic',
          'sourceFile',
          'sourceSection',
          'explanation',
        ],
      },
    },
  },
  required: ['questions'],
};

const EXPLANATION_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    isCorrect: {
      type: Type.BOOLEAN,
      description: 'Whether the student answer is correct.',
    },
    whySelectedIncorrect: {
      type: Type.STRING,
      description:
        'If incorrect, explain in simple language why the student selected/typed answer is wrong. Empty string if correct.',
    },
    whyCorrectRight: {
      type: Type.STRING,
      description: 'Explain in simple language why the correct answer is right, grounded in the notes.',
    },
    simpleExplanation: {
      type: Type.STRING,
      description: 'Friendly 1-2 sentence takeaway summarizing the concept.',
    },
    missingFromNotesNote: {
      type: Type.STRING,
      description:
        'If any detail about the student choice or edge case is missing from the uploaded notes, explicitly mention that here; otherwise empty string.',
    },
    sourceReference: {
      type: Type.STRING,
      description: 'Exact file and page/slide/section citation.',
    },
  },
  required: [
    'isCorrect',
    'whySelectedIncorrect',
    'whyCorrectRight',
    'simpleExplanation',
    'missingFromNotesNote',
    'sourceReference',
  ],
};

const CHAT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    answer: {
      type: Type.STRING,
      description:
        'Clear, helpful, markdown-formatted answer grounded strictly in the uploaded notes. If the notes do not contain the answer, state that clearly.',
    },
    missingInfo: {
      type: Type.BOOLEAN,
      description: 'True if the uploaded notes do not contain enough information to fully answer.',
    },
    sources: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          file: { type: Type.STRING },
          section: { type: Type.STRING },
          snippet: { type: Type.STRING },
        },
        required: ['file', 'section', 'snippet'],
      },
    },
  },
  required: ['answer', 'missingInfo', 'sources'],
};

function buildDifficultyGuidance(difficulty) {
  switch (difficulty) {
    case 'easy':
      return 'Easy: focus on core definitions, direct facts, and foundational concepts explicitly stated in the notes.';
    case 'hard':
      return 'Hard: focus on multi-step reasoning, subtle distinctions, comparisons, edge cases, and application of concepts strictly from the notes.';
    default:
      return 'Medium: focus on conceptual understanding, cause-and-effect, and relationships between ideas in the notes.';
  }
}

export async function generateQuizQuestions({
  chunks,
  count,
  difficulty = 'medium',
  questionTypes = ['mcq', 'true_false', 'fill_blank'],
  existingQuestions = [],
  focusTopics = [],
  missedQuestionsContext = [],
}) {
  const ai = getClient();
  const formattedNotes = formatChunksForPrompt(chunks);
  const availableFiles = Array.from(
    new Set(chunks.map((c) => c.relative_path || c.relativePath || c.original_name).filter(Boolean))
  );

  const collected = [];
  const seenStems = [...existingQuestions];
  const maxAttempts = 2;

  for (let attempt = 1; attempt <= maxAttempts && collected.length < count; attempt++) {
    const needed = count - collected.length;
    // Ask for slightly extra only on small counts or retries to absorb any validation filtering
    const askCount = attempt === 1 ? Math.min(needed + 2, 25) : Math.min(needed + 3, 25);

    const avoidanceList = seenStems.slice(-40);
    const focusText =
      focusTopics.length > 0
        ? `\nFOCUS TOPICS (prioritize these weak topics): ${focusTopics.join(', ')}`
        : '';
    const missedText =
      missedQuestionsContext.length > 0
        ? `\nPREVIOUSLY MISSED CONCEPTS (create fresh or reinforced practice questions covering these gaps):\n${missedQuestionsContext
            .slice(0, 10)
            .map((m, i) => `${i + 1}. Topic: ${m.topic} | Missed concept: ${m.question_text}`)
            .join('\n')}`
        : '';
    const avoidText =
      avoidanceList.length > 0
        ? `\nDO NOT DUPLICATE OR PARAPHRASE THESE EXISTING QUESTIONS:\n${avoidanceList
            .map((q, i) => `${i + 1}. ${q}`)
            .join('\n')}`
        : '';

    const prompt = `You are Note2Quiz AI, an expert educational assessment designer.
Generate ${askCount} unique quiz questions STRICTLY from the study notes below.

RULES:
1. Ground EVERY question, option, answer, and explanation strictly in the provided notes. Never use outside facts not present in the notes.
2. Allowed question types: ${questionTypes.join(', ')}. Distribute evenly across the allowed types.
3. Difficulty: ${buildDifficultyGuidance(difficulty)}
4. For "mcq": provide exactly 4 plausible, distinct answer choices (no "All of the above" or trivial filler), and set "correctAnswer" to match one of the 4 options verbatim.
5. For "true_false": set "options" to ["True", "False"] and "correctAnswer" to "True" or "False". Make false statements subtly wrong based on the notes, not absurd.
6. For "fill_blank": include exactly one "_____" blank in "question" for a key term/concept, set "options" to [], and list acceptable short answers in "acceptableAnswers".
7. Set "sourceFile" and "sourceSection" to the exact [SOURCE FILE | SECTION] header where the answer appears.
8. Keep explanations simple, clear, and educational.${focusText}${missedText}${avoidText}

STUDY NOTES:
${formattedNotes}`;

    const response = await ai.models.generateContent({
      model: config.geminiModel,
      contents: prompt,
      config: {
        temperature: 0.4,
        responseMimeType: 'application/json',
        responseSchema: QUIZ_RESPONSE_SCHEMA,
      },
    });

    const rawText = response.text || '{}';
    let parsedJson;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      parsedJson = { questions: [] };
    }

    const { valid } = validateAndCleanQuestions(parsedJson.questions || [], {
      allowedTypes: questionTypes,
      existingStems: seenStems,
      availableFiles,
    });

    for (const item of valid) {
      if (collected.length >= count) break;
      collected.push(item);
      seenStems.push(item.question);
    }
  }

  return collected;
}

export async function evaluateAndExplainAnswer({
  questionRow,
  userAnswer,
  deterministicCorrect,
  needsSemanticCheck,
  contextChunks,
}) {
  const fallbackSourceRef = `${questionRow.source_file} (${questionRow.source_section})`;

  if (!isGeminiConfigured()) {
    return {
      isCorrect: deterministicCorrect,
      whySelectedIncorrect: deterministicCorrect
        ? ''
        : `Your answer "${userAnswer}" does not match the note-grounded answer "${questionRow.correct_answer}".`,
      whyCorrectRight: questionRow.base_explanation,
      simpleExplanation: questionRow.base_explanation,
      missingFromNotesNote: '',
      sourceReference: fallbackSourceRef,
    };
  }

  try {
    const ai = getClient();
    const formattedNotes = formatChunksForPrompt(contextChunks);
    const prompt = `You are a patient, clear tutor explaining a quiz answer to a student.

QUESTION TYPE: ${questionRow.type}
QUESTION: ${questionRow.question_text}
OPTIONS: ${questionRow.options_json}
EXPECTED CORRECT ANSWER: ${questionRow.correct_answer}
STUDENT'S ANSWER: ${userAnswer}
INITIAL CHECK: ${
      needsSemanticCheck
        ? 'Needs semantic check — this is a fill-in-the-blank answer that did not match verbatim. Decide if the student answer is semantically correct according to the notes.'
        : deterministicCorrect
          ? 'The student answered CORRECTLY (keep isCorrect = true).'
          : 'The student answered INCORRECTLY (keep isCorrect = false).'
    }
PRIMARY SOURCE: ${fallbackSourceRef}

RELEVANT STUDY NOTES:
${formattedNotes}

INSTRUCTIONS:
1. Ground every statement strictly in the provided STUDY NOTES.
2. Use simple, friendly student language.
3. If the student is wrong, clearly explain why "${userAnswer}" is incorrect (and if the notes do not mention why that specific wrong option/term is wrong, explicitly note that in missingFromNotesNote).
4. Explain clearly why "${questionRow.correct_answer}" is right using the notes.
5. If any aspect needed to judge an edge case is missing from the uploaded notes, explicitly state that in missingFromNotesNote.`;

    const response = await ai.models.generateContent({
      model: config.geminiModel,
      contents: prompt,
      config: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: EXPLANATION_RESPONSE_SCHEMA,
      },
    });

    const result = JSON.parse(response.text || '{}');
    const finalCorrect = needsSemanticCheck ? Boolean(result.isCorrect) : deterministicCorrect;

    return {
      isCorrect: finalCorrect,
      whySelectedIncorrect: finalCorrect
        ? ''
        : result.whySelectedIncorrect ||
          `Your answer "${userAnswer}" differs from "${questionRow.correct_answer}".`,
      whyCorrectRight: result.whyCorrectRight || questionRow.base_explanation,
      simpleExplanation: result.simpleExplanation || questionRow.base_explanation,
      missingFromNotesNote: result.missingFromNotesNote || '',
      sourceReference: result.sourceReference || fallbackSourceRef,
    };
  } catch {
    return {
      isCorrect: deterministicCorrect,
      whySelectedIncorrect: deterministicCorrect
        ? ''
        : `Your answer "${userAnswer}" does not match "${questionRow.correct_answer}".`,
      whyCorrectRight: questionRow.base_explanation,
      simpleExplanation: questionRow.base_explanation,
      missingFromNotesNote: '',
      sourceReference: fallbackSourceRef,
    };
  }
}

export async function answerNotesQuestion({ question, chatHistory = [], contextChunks = [] }) {
  const ai = getClient();
  const formattedNotes = formatChunksForPrompt(contextChunks);
  const recentHistory = chatHistory
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Student' : 'Assistant'}: ${m.content}`)
    .join('\n');

  const prompt = `You are Note2Quiz AI's Study Assistant ("Ask Your Notes").
Answer the student's question STRICTLY using ONLY the uploaded STUDY NOTES below.

RULES:
1. Do NOT invent or bring in outside facts not present in the notes.
2. If the notes only partially cover the question, answer the part that IS in the notes and explicitly state what information is missing from the uploaded notes, and set "missingInfo" to true.
3. If the notes do not contain the answer at all, say so clearly and politely, and set "missingInfo" to true.
4. Cite exact file names and sections/pages/slides in "sources" with short verbatim snippets.
5. Format "answer" cleanly in Markdown (use bullet points or bold key terms where helpful).

${recentHistory ? `RECENT CONVERSATION:\n${recentHistory}\n\n` : ''}STUDENT QUESTION:
${question}

RELEVANT STUDY NOTES:
${formattedNotes || '(No notes text available)'}`;

  const response = await ai.models.generateContent({
    model: config.geminiModel,
    contents: prompt,
    config: {
      temperature: 0.25,
      responseMimeType: 'application/json',
      responseSchema: CHAT_RESPONSE_SCHEMA,
    },
  });

  const parsed = JSON.parse(response.text || '{}');
  return {
    answer: parsed.answer || 'I could not find an answer in your uploaded notes.',
    missingInfo: Boolean(parsed.missingInfo),
    sources: Array.isArray(parsed.sources) ? parsed.sources : [],
  };
}
