const MAX_CHUNK_CHARS = 1800;
const CHUNK_OVERLAP = 150;

/**
 * Splits long text into overlapping chunks while preserving line/paragraph boundaries where possible.
 */
export function splitTextIntoChunks(text, baseLabel = 'Section') {
  const cleaned = text.replace(/\r\n/g, '\n').replace(/\u0000/g, '').trim();
  if (!cleaned) return [];

  if (cleaned.length <= MAX_CHUNK_CHARS) {
    return [{ sourceLabel: baseLabel, content: cleaned }];
  }

  const chunks = [];
  const paragraphs = cleaned.split(/\n{2,}/);
  let buffer = '';
  let part = 1;

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;

    if (trimmed.length > MAX_CHUNK_CHARS) {
      if (buffer.trim()) {
        chunks.push({ sourceLabel: `${baseLabel} (Part ${part++})`, content: buffer.trim() });
        buffer = '';
      }
      let start = 0;
      while (start < trimmed.length) {
        const end = Math.min(start + MAX_CHUNK_CHARS, trimmed.length);
        chunks.push({
          sourceLabel: `${baseLabel} (Part ${part++})`,
          content: trimmed.slice(start, end).trim(),
        });
        if (end >= trimmed.length) break;
        start = Math.max(0, end - CHUNK_OVERLAP);
      }
      continue;
    }

    if ((buffer + '\n\n' + trimmed).length > MAX_CHUNK_CHARS && buffer.trim()) {
      chunks.push({ sourceLabel: `${baseLabel} (Part ${part++})`, content: buffer.trim() });
      const tail = buffer.slice(-CHUNK_OVERLAP).trim();
      buffer = tail ? `${tail}\n\n${trimmed}` : trimmed;
    } else {
      buffer = buffer ? `${buffer}\n\n${trimmed}` : trimmed;
    }
  }

  if (buffer.trim()) {
    chunks.push({
      sourceLabel: part === 1 ? baseLabel : `${baseLabel} (Part ${part})`,
      content: buffer.trim(),
    });
  }

  return chunks;
}

export async function extractTxt(buffer) {
  // Detect obvious binary null bytes before decoding
  const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
  let nullBytes = 0;
  for (const byte of sample) {
    if (byte === 0) nullBytes++;
  }
  if (nullBytes > 4) {
    throw new Error('The file appears to contain binary data rather than readable plain text.');
  }

  const text = buffer.toString('utf8').replace(/^\uFEFF/, '').trim();
  if (!text) {
    throw new Error('The text file is empty.');
  }

  const lines = text.split(/\r?\n/);
  const sections = [];
  const LINES_PER_SECTION = 60;

  if (lines.length <= LINES_PER_SECTION) {
    sections.push(...splitTextIntoChunks(text, 'Lines 1-' + lines.length));
  } else {
    for (let i = 0; i < lines.length; i += LINES_PER_SECTION) {
      const slice = lines.slice(i, i + LINES_PER_SECTION).join('\n').trim();
      if (!slice) continue;
      const startLine = i + 1;
      const endLine = Math.min(i + LINES_PER_SECTION, lines.length);
      sections.push(...splitTextIntoChunks(slice, `Lines ${startLine}-${endLine}`));
    }
  }

  return {
    pageOrSectionCount: sections.length,
    sections,
  };
}
