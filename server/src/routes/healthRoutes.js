import { Router } from 'express';
import { config } from '../config.js';
import { isGeminiConfigured } from '../services/geminiService.js';

const router = Router();

router.get('/', (req, res) => {
  res.json({
    ok: true,
    app: 'Note2Quiz AI',
    geminiConfigured: isGeminiConfigured(),
    model: config.geminiModel,
    maxFileSizeMb: config.maxFileSizeMb,
    supportedFormats: ['PDF', 'DOCX', 'PPTX', 'TXT'],
  });
});

export default router;
