# Note2Quiz AI – System Architecture

## Overview
**Note2Quiz AI – Turn Your Notes Into Knowledge** is a full-stack AI-powered educational web application built with React, TypeScript, Tailwind CSS, Node.js, Express, `node:sqlite`, and the Google Gemini API (`@google/genai`).

---

## Architecture Diagram

```
+-------------------------------------------------------------------+
|                        React + Vite Frontend                       |
|  Landing | Dashboard | Upload & Library | Quiz | Results | Chat   |
+---------------------------------+---------------------------------+
                                  | REST / JSON + Multipart FormData
                                  v
+-------------------------------------------------------------------+
|                     Node.js + Express Backend                      |
|                                                                   |
|  +------------------+   +-------------------+   +---------------+ |
|  | Upload & Extract |   | Retrieval Engine  |   | Gemini AI     | |
|  | - PDF (pdfjs)    |-->| - BM25/TF-IDF     |-->| - Quiz Gen    | |
|  | - DOCX (mammoth) |   |   chunk scoring   |   | - Eval &      | |
|  | - PPTX (jszip)   |   | - Topic filtering |   |   Explain     | |
|  | - TXT (utf-8)    |   +-------------------+   | - Ask Notes   | |
|  +------------------+                           +---------------+ |
|           |                                             |         |
|           v                                             v         |
|  +--------------------------------------------------------------+ |
|  | Zod Schema + Domain Answer Validation & Deduplication        | |
|  +--------------------------------------------------------------+ |
|                                  |                                |
|                                  v                                |
|  +--------------------------------------------------------------+ |
|  |           SQLite Persistence (node:sqlite DatabaseSync)       | |
|  | study_sets | uploaded_files | note_chunks | quizzes |         | |
|  | quiz_questions | chat_messages                                | |
|  +--------------------------------------------------------------+ |
+-------------------------------------------------------------------+
```

---

## Core Subsystems

### 1. Recursive Folder & Multi-Format Ingestion (`server/src/services/extractors/`)
- **Frontend traversal (`client/src/lib/folderReader.ts`)**: Supports both `<input webkitdirectory>` and HTML5 drag-and-drop `webkitGetAsEntry()` recursive directory traversal, preserving relative folder paths (e.g. `CS101/Week 3/graphs.pptx`).
- **Upload handling (`multer`)**: Streams files to disk (`server/uploads/`) up to 50 MB per file, reports real upload progress via `XMLHttpRequest`, and cleans up temp files immediately after extraction.
- **Format Extractors**:
  - **PDF (`pdfjs-dist`)**: Extracts text page-by-page (`Page 1`, `Page 2`, ...) and detects encrypted, corrupted, or image-only PDFs with actionable errors.
  - **DOCX (`mammoth`)**: Extracts text and chunks into logical sections (`Section 1`, `Section 2`, ...).
  - **PPTX (`jszip` + `fast-xml-parser`)**: Parses `ppt/slides/slide*.xml` and speaker notes `ppt/notesSlides/notesSlide*.xml` in slide order (`Slide 1`, `Slide 2`, ...).
  - **TXT**: Reads UTF-8 text and segments large files into overlapping readable sections (`Section 1`, ...).
- Unsupported files (e.g., images, binaries) and unreadable files are recorded with `status: 'error'` and an explicit `error_message` without aborting valid files in the batch.

### 2. Chunk Retrieval (`server/src/services/retrievalService.js`)
- Splits large documents into manageable chunks (~1,800 chars) labeled by file and page/slide/section.
- Uses tokenized TF-IDF/BM25-style scoring to select the most relevant chunks for:
  - Topic-focused Smart Revision quizzes
  - Grounded "Ask Your Notes" Q&A
  - Balanced sampling across all files/sections for full-coverage quiz generation.

### 3. Gemini AI Service & Validation (`server/src/services/geminiService.js`, `validationService.js`)
- Uses `@google/genai` with server-side `process.env.GEMINI_API_KEY` and `process.env.GEMINI_MODEL` (default `gemini-2.5-flash`).
- **Structured JSON Quiz Generation**: Uses `responseMimeType: 'application/json'` and strict `responseSchema` for `mcq`, `true_false`, and `fill_blank` items.
- **Validation Pipeline**:
  - Validates schema with `zod`.
  - Verifies MCQ has 4 distinct options and `correctAnswer` matches one option exactly.
  - Verifies True/False has `"True"` or `"False"`.
  - Verifies Fill-in-the-blank includes a blank marker (`_____`) and non-empty `correctAnswer`.
  - Normalizes and deduplicates against both the current batch and previously generated questions in the study set.
- **Answer Security**: `GET /api/quizzes/:id` redacts `correctAnswer`, `acceptableAnswers`, and `explanation` for any unanswered question so answers are never leaked to the client before submission.
- **Post-Submission AI Evaluation & Explanation**: `POST /api/quizzes/:id/answer` evaluates the user's submission, generates tailored feedback explaining why the chosen answer is wrong (if incorrect) and why the right answer is correct in simple language grounded in the notes, and explicitly flags any gaps in the uploaded notes.

### 4. Performance Analytics & Smart Revision (`server/src/routes/analyticsRoutes.js`, `quizRoutes.js`)
- Aggregates accuracy, score trends across attempts, time taken, and per-topic accuracy.
- Identifies weak topics (`accuracy < 70%` or missed questions).
- **Smart Revision**:
  - **Retry Missed Questions**: Builds a targeted revision quiz from previously incorrect questions and related concepts.
  - **Practice Weak Topics**: Retrieves chunks matching weak topics and generates fresh targeted Gemini questions.

### 5. Ask Your Notes Chat (`server/src/routes/chatRoutes.js`)
- Persists conversation threads per study set.
- Retrieves top-ranked chunks, instructs Gemini to answer strictly from the retrieved context with explicit source citations, and clearly informs the user when the notes do not cover the question.
