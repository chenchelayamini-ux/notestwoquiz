import mammoth from 'mammoth';
import { splitTextIntoChunks } from './txtExtractor.js';

export async function extractDocx(buffer) {
  let result;
  try {
    result = await mammoth.extractRawText({ buffer });
  } catch (err) {
    throw new Error(`Unable to read DOCX file: ${err.message || 'file may be corrupted or encrypted'}.`);
  }

  const text = (result?.value || '').trim();
  if (!text) {
    throw new Error('The DOCX document contains no readable text.');
  }

  const sections = splitTextIntoChunks(text, 'Document Section');
  // Relabel sequentially if multiple parts were generated
  const labeledSections = sections.map((sec, idx) => ({
    sourceLabel: sections.length === 1 ? 'Document Body' : `Section ${idx + 1}`,
    content: sec.content,
  }));

  return {
    pageOrSectionCount: labeledSections.length,
    sections: labeledSections,
  };
}
