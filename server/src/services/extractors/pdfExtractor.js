import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { splitTextIntoChunks } from './txtExtractor.js';

export async function extractPdf(buffer) {
  let pdfDoc;
  try {
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
      isEvalSupported: false,
      verbosity: 0,
    });
    pdfDoc = await loadingTask.promise;
  } catch (err) {
    const msg = err?.message || '';
    if (msg.toLowerCase().includes('password')) {
      throw new Error('This PDF is password-protected and cannot be read.');
    }
    throw new Error(`Could not parse PDF file: ${msg || 'corrupted or invalid PDF format'}.`);
  }

  const numPages = pdfDoc.numPages || 0;
  if (numPages === 0) {
    throw new Error('The PDF contains zero pages.');
  }

  const sections = [];

  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const textContent = await page.getTextContent();
    const lines = [];
    let currentLine = '';
    let lastY = null;

    for (const item of textContent.items) {
      if (!('str' in item)) continue;
      const y = item.transform?.[5];
      if (lastY !== null && y !== undefined && Math.abs(y - lastY) > 4) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = item.str;
      } else {
        currentLine += (currentLine && !currentLine.endsWith(' ') && !item.str.startsWith(' ') ? ' ' : '') + item.str;
      }
      lastY = y;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());

    const pageText = lines.join('\n').trim();
    if (pageText) {
      sections.push(...splitTextIntoChunks(pageText, `Page ${pageNum}`));
    }
  }

  if (sections.length === 0) {
    throw new Error(
      `Scanned or image-only PDF detected (${numPages} page${numPages > 1 ? 's' : ''}, 0 extractable text characters). Please upload a text-based PDF.`
    );
  }

  return {
    pageOrSectionCount: numPages,
    sections,
  };
}
