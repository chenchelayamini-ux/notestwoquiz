import dotenv from 'dotenv';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_ROOT = path.resolve(__dirname, '..');
const isVercel = Boolean(process.env.VERCEL);

dotenv.config({ path: path.join(SERVER_ROOT, '.env') });

export const config = {
  serverRoot: SERVER_ROOT,
  isVercel,
  port: Number(process.env.PORT || 5000),
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim(),
  maxFileSizeMb: Number(process.env.MAX_FILE_SIZE_MB || 50),
  maxFileSizeBytes: Number(process.env.MAX_FILE_SIZE_MB || 50) * 1024 * 1024,
  clientOrigin:
    process.env.CLIENT_ORIGIN ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:5173'),
  uploadDir: isVercel ? path.join(os.tmpdir(), 'note2quiz-uploads') : path.join(SERVER_ROOT, 'uploads'),
  dataDir: isVercel ? path.join(os.tmpdir(), 'note2quiz-data') : path.join(SERVER_ROOT, 'data'),
  dbPath:
    process.env.DB_PATH ||
    (isVercel ? path.join(os.tmpdir(), 'note2quiz.sqlite') : path.join(SERVER_ROOT, 'data', 'note2quiz.sqlite')),
};
