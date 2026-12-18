import fs from 'node:fs/promises';
import path from 'node:path';
import { extractPdf } from './pdfExtractor.js';
import { extractDocx } from './docxExtractor.js';
import { extractPptx } from './pptxExtractor.js';
import { extractTxt } from './txtExtractor.js';

export const SUPPORTED_EXTENSIONS = new Set(['.pdf', '.docx', '.pptx', '.txt']);

export async function extractFromFile(filePath, originalName) {
  const ext = path.extname(originalName || filePath).toLowerCase();

  if (!SUPPORTED_EXTENSIONS.has(ext)) {
    throw new Error(
      `Unsupported file format "${ext || 'unknown'}". Supported formats are PDF, DOCX, PPTX, and TXT.`
    );
  }

  const buffer = await fs.readFile(filePath);
  if (!buffer || buffer.length === 0) {
    throw new Error('The uploaded file is empty (0 bytes).');
  }

  switch (ext) {
    case '.pdf':
      return { extension: ext, ...(await extractPdf(buffer)) };
    case '.docx':
      return { extension: ext, ...(await extractDocx(buffer)) };
    case '.pptx':
      return { extension: ext, ...(await extractPptx(buffer)) };
    case '.txt':
      return { extension: ext, ...(await extractTxt(buffer)) };
    default:
      throw new Error(`Unsupported file format "${ext}".`);
  }
}
