import type {
  AnalyticsOverview,
  ChatMessage,
  Difficulty,
  HealthStatus,
  NoteChunk,
  QuestionCount,
  QuestionType,
  QuizMeta,
  QuizQuestion,
  QuizResults,
  StudySet,
  UploadedFile,
} from '../types';
import type { CollectedFile } from './folderReader';

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`) as Error & {
      status?: number;
      code?: string;
    };
    err.status = res.status;
    err.code = data.code;
    throw err;
  }
  return data as T;
}

export const api = {
  getHealth: () => request<HealthStatus>('/api/health'),

  listStudySets: () => request<{ studySets: StudySet[] }>('/api/study-sets'),

  createStudySet: (name: string, description = '') =>
    request<{ studySet: StudySet }>('/api/study-sets', {
      method: 'POST',
      body: JSON.stringify({ name, description }),
    }),

  getStudySet: (id: string) =>
    request<{ studySet: StudySet; files: UploadedFile[]; totalChunks: number }>(`/api/study-sets/${id}`),

  deleteStudySet: (id: string) =>
    request<{ deleted: boolean }>(`/api/study-sets/${id}`, { method: 'DELETE' }),

  uploadFiles: (
    studySetId: string,
    items: CollectedFile[],
    onProgress?: (percent: number, phase: 'uploading' | 'processing') => void
  ): Promise<{
    uploaded: UploadedFile[];
    summary: { total: number; ready: number; failed: number };
  }> => {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      const relativePaths: string[] = [];

      for (const item of items) {
        formData.append('files', item.file, item.file.name);
        relativePaths.push(item.relativePath);
      }
      formData.append('relativePaths', JSON.stringify(relativePaths));

      const xhr = new XMLHttpRequest();
      xhr.open('POST', `/api/study-sets/${studySetId}/files`);

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) {
          const pct = Math.round((event.loaded / event.total) * 100);
          onProgress(pct, pct >= 100 ? 'processing' : 'uploading');
        }
      };

      xhr.onload = () => {
        try {
          const json = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(json);
          } else {
            reject(new Error(json.error || `Upload failed with status ${xhr.status}`));
          }
        } catch {
          reject(new Error(`Upload failed with status ${xhr.status}`));
        }
      };

      xhr.onerror = () => reject(new Error('Network error while uploading files.'));
      xhr.send(formData);
    });
  },

  getFileChunks: (studySetId: string, fileId: string) =>
    request<{ file: UploadedFile; chunks: NoteChunk[] }>(
      `/api/study-sets/${studySetId}/files/${fileId}/chunks`
    ),

  deleteFile: (studySetId: string, fileId: string) =>
    request<{ deleted: boolean }>(`/api/study-sets/${studySetId}/files/${fileId}`, {
      method: 'DELETE',
    }),

  generateQuiz: (payload: {
    studySetId: string;
    count: QuestionCount;
    difficulty: Difficulty;
    questionTypes: QuestionType[];
    title?: string;
    focusTopics?: string[];
  }) =>
    request<{ quizId: string; title: string; totalQuestions: number }>('/api/quizzes/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  generateSmartRevision: (payload: {
    studySetId: string;
    mode: 'missed_questions' | 'weak_topics';
    count: QuestionCount;
    difficulty: Difficulty;
  }) =>
    request<{ quizId: string; title: string; focusTopics: string[]; totalQuestions: number }>(
      '/api/quizzes/smart-revision',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  getQuiz: (quizId: string) =>
    request<{ quiz: QuizMeta; questions: QuizQuestion[] }>(`/api/quizzes/${quizId}`),

  submitAnswer: (quizId: string, questionId: string, userAnswer: string) =>
    request<{
      questionId: string;
      isCorrect: boolean;
      userAnswer: string;
      correctAnswer: string;
      sourceFile: string;
      sourceSection: string;
      sourceExcerpt: string;
      feedback: QuizQuestion['feedback'];
      quizProgress?: { answeredCount: number; totalQuestions: number; score: number };
    }>(`/api/quizzes/${quizId}/answer`, {
      method: 'POST',
      body: JSON.stringify({ questionId, userAnswer }),
    }),

  completeQuiz: (quizId: string, timeTakenSeconds: number) =>
    request<{ quizId: string; status: string; score: number; totalQuestions: number; accuracy: number }>(
      `/api/quizzes/${quizId}/complete`,
      {
        method: 'POST',
        body: JSON.stringify({ timeTakenSeconds }),
      }
    ),

  getQuizResults: (quizId: string) => request<QuizResults>(`/api/quizzes/${quizId}/results`),

  getAnalytics: (studySetId?: string) =>
    request<AnalyticsOverview>(
      studySetId ? `/api/analytics/overview?studySetId=${encodeURIComponent(studySetId)}` : '/api/analytics/overview'
    ),

  getChatHistory: (studySetId: string) =>
    request<{ studySet: StudySet; messages: ChatMessage[] }>(`/api/chat/${studySetId}`),

  sendChatMessage: (studySetId: string, message: string) =>
    request<{ userMessage: ChatMessage; assistantMessage: ChatMessage }>(`/api/chat/${studySetId}`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),

  clearChatHistory: (studySetId: string) =>
    request<{ cleared: boolean }>(`/api/chat/${studySetId}`, { method: 'DELETE' }),
};
