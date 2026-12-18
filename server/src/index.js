import express from 'express';
import cors from 'cors';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { getDb } from './db/database.js';
import healthRoutes from './routes/healthRoutes.js';
import studySetRoutes from './routes/studySetRoutes.js';
import quizRoutes from './routes/quizRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import chatRoutes from './routes/chatRoutes.js';

export function createApp() {
  const app = express();
  getDb();

  app.use(
    cors({
      origin: config.clientOrigin === '*' ? true : [config.clientOrigin, 'http://127.0.0.1:5173', 'http://localhost:5173'],
      credentials: true,
    })
  );
  app.use(express.json({ limit: '5mb' }));

  app.use('/api/health', healthRoutes);
  app.use('/api/study-sets', studySetRoutes);
  app.use('/api/quizzes', quizRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/chat', chatRoutes);

  // Serve built React client locally in production (Vercel CDN serves client/dist directly)
  const clientDist = path.resolve(config.serverRoot, '..', 'client', 'dist');
  if (!config.isVercel && fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  // Centralized error handling (including Multer file size / count errors & Gemini config errors)
  app.use((err, req, res, _next) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          error: `File exceeds the ${config.maxFileSizeMb} MB size limit. Split very large files or upload smaller segments.`,
        });
      }
      if (err.code === 'LIMIT_FILE_COUNT') {
        return res.status(400).json({
          error: 'Too many files in a single upload batch (max 150 files at once).',
        });
      }
      return res.status(400).json({ error: `Upload error: ${err.message}` });
    }

    const status = err.statusCode || err.status || 500;
    const message = err.message || 'An unexpected server error occurred.';
    if (status >= 500) {
      console.error('[Server Error]', err);
    }
    res.status(status).json({
      error: message,
      code: err.code || undefined,
    });
  });

  return app;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isMain) {
  const app = createApp();
  app.listen(config.port, () => {
    console.log(`Note2Quiz AI API listening on http://localhost:${config.port}`);
  });
}
