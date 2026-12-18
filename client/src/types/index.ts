export type QuestionType = 'mcq' | 'true_false' | 'fill_blank';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type QuestionCount = 5 | 10 | 15 | 20;

export interface HealthStatus {
  ok: boolean;
  app: string;
  geminiConfigured: boolean;
  model: string;
  maxFileSizeMb: number;
  supportedFormats: string[];
}

export interface StudySet {
  id: string;
  name: string;
  description: string;
  created_at: string;
  total_files?: number;
  ready_files?: number;
  error_files?: number;
  total_chars?: number;
  quiz_count?: number;
  avg_accuracy?: number | null;
}

export interface UploadedFile {
  id: string;
  study_set_id?: string;
  original_name: string;
  relative_path: string;
  extension: string;
  size_bytes: number;
  status: 'ready' | 'error';
  error_message: string | null;
  char_count: number;
  page_or_section_count: number;
  created_at: string;
}

export interface NoteChunk {
  id: string;
  chunk_index: number;
  source_label: string;
  content: string;
  char_count: number;
}

export interface AnswerFeedback {
  isCorrect: boolean;
  whySelectedIncorrect: string;
  whyCorrectRight: string;
  simpleExplanation: string;
  missingFromNotesNote: string;
  sourceReference: string;
}

export interface QuizQuestion {
  id: string;
  questionIndex: number;
  type: QuestionType;
  question: string;
  options: string[];
  topic: string;
  answered: boolean;
  // Only populated after the student submits an answer
  userAnswer?: string | null;
  isCorrect?: boolean;
  correctAnswer?: string;
  sourceFile?: string;
  sourceSection?: string;
  sourceExcerpt?: string;
  baseExplanation?: string;
  feedback?: AnswerFeedback | null;
}

export interface QuizMeta {
  id: string;
  study_set_id: string;
  studySetName: string;
  title: string;
  mode: 'standard' | 'smart_revision_missed' | 'smart_revision_weak_topics';
  difficulty: Difficulty;
  requested_count: number;
  actual_count: number;
  questionTypes: QuestionType[];
  focusTopics: string[];
  status: 'in_progress' | 'completed';
  score: number;
  total_questions: number;
  accuracy: number;
  time_taken_seconds: number;
  started_at: string;
  completed_at: string | null;
}

export interface TopicStat {
  topic: string;
  study_set_id?: string;
  study_set_name?: string;
  total: number;
  correct: number;
  incorrect: number;
  accuracy: number;
}

export interface QuizResults {
  quiz: QuizMeta;
  summary: {
    score: number;
    totalQuestions: number;
    percentage: number;
    accuracy: number;
    correctCount: number;
    incorrectCount: number;
    unansweredCount: number;
    timeTakenSeconds: number;
    avgSecondsPerQuestion: number;
  };
  topicBreakdown: TopicStat[];
  weakTopics: TopicStat[];
  questions: QuizQuestion[];
}

export interface AnalyticsOverview {
  totals: {
    totalStudySets: number;
    readyFiles: number;
    totalQuizzes: number;
    completedQuizzes: number;
    avgAccuracy: number;
    totalStudySeconds: number;
    missedQuestionsCount: number;
  };
  attemptTrend: Array<{
    id: string;
    title: string;
    mode: string;
    difficulty: string;
    score: number;
    total_questions: number;
    accuracy: number;
    time_taken_seconds: number;
    completed_at: string;
  }>;
  topicStats: TopicStat[];
  weakTopics: TopicStat[];
  recentQuizzes: QuizMeta[];
}

export interface ChatSource {
  file: string;
  section: string;
  snippet: string;
}

export interface ChatMessage {
  id: string;
  studySetId: string;
  role: 'user' | 'assistant';
  content: string;
  sources: ChatSource[];
  missingInfo: boolean;
  createdAt: string;
}
